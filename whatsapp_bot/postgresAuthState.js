const { initAuthCreds, BufferJSON } = require('@whiskeysockets/baileys');

module.exports = async function usePostgresAuthState(pool, sessionName = 'baileys_session') {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS baileys_auth (
            session_name VARCHAR(255),
            key_id VARCHAR(255),
            data JSONB,
            PRIMARY KEY (session_name, key_id)
        );
    `);

    const writeData = async (data, id) => {
        const jsonStr = JSON.stringify(data, BufferJSON.replacer);
        await pool.query(
            `INSERT INTO baileys_auth (session_name, key_id, data)
             VALUES ($1, $2, $3::jsonb)
             ON CONFLICT (session_name, key_id) DO UPDATE SET data = EXCLUDED.data`,
            [sessionName, id, jsonStr]
        );
    };

    const readData = async (id) => {
        const res = await pool.query(
            `SELECT data FROM baileys_auth WHERE session_name = $1 AND key_id = $2`,
            [sessionName, id]
        );
        if (res.rows.length > 0) {
            return JSON.parse(JSON.stringify(res.rows[0].data), BufferJSON.reviver);
        }
        return null;
    };

    const clearSession = async () => {
        await pool.query(
            `DELETE FROM baileys_auth WHERE session_name = $1`,
            [sessionName]
        );
    };

    let creds = await readData('creds');
    if (!creds) {
        creds = initAuthCreds();
        await writeData(creds, 'creds');
    }

    // Serialize creds writes so rapid bursts never overwrite newer state out-of-order
    let credWriteQueue = Promise.resolve();
    const saveCreds = () => {
        credWriteQueue = credWriteQueue
            .then(() => writeData(creds, 'creds'))
            .catch((err) => console.error('Failed to persist Baileys creds:', err.message));
        return credWriteQueue;
    };

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    const data = {};
                    if (!ids || ids.length === 0) return data;
                    const keyIds = ids.map((id) => `${type}-${id}`);
                    const res = await pool.query(
                        `SELECT key_id, data FROM baileys_auth WHERE session_name = $1 AND key_id = ANY($2::text[])`,
                        [sessionName, keyIds]
                    );
                    const rowMap = new Map();
                    for (const row of res.rows) {
                        rowMap.set(row.key_id, row.data);
                    }
                    const proto = require('@whiskeysockets/baileys').proto;
                    for (const id of ids) {
                        const raw = rowMap.get(`${type}-${id}`);
                        let value = raw !== undefined ? JSON.parse(JSON.stringify(raw), BufferJSON.reviver) : null;
                        if (type === 'app-state-sync-key' && value) {
                            value = proto.Message.AppStateSyncKeyData.fromObject(value);
                        }
                        data[id] = value;
                    }
                    return data;
                },
                set: async (data) => {
                    const upserts = [];
                    const deletes = [];
                    for (const category in data) {
                        for (const id in data[category]) {
                            const value = data[category][id];
                            const key = `${category}-${id}`;
                            if (value) {
                                upserts.push([key, JSON.stringify(value, BufferJSON.replacer)]);
                            } else {
                                deletes.push(key);
                            }
                        }
                    }
                    if (upserts.length === 0 && deletes.length === 0) return;
                    const client = await pool.connect();
                    try {
                        await client.query('BEGIN');
                        for (const [k, jsonStr] of upserts) {
                            await client.query(
                                `INSERT INTO baileys_auth (session_name, key_id, data)
                                 VALUES ($1, $2, $3::jsonb)
                                 ON CONFLICT (session_name, key_id) DO UPDATE SET data = EXCLUDED.data`,
                                [sessionName, k, jsonStr]
                            );
                        }
                        if (deletes.length > 0) {
                            await client.query(
                                `DELETE FROM baileys_auth WHERE session_name = $1 AND key_id = ANY($2::text[])`,
                                [sessionName, deletes]
                            );
                        }
                        await client.query('COMMIT');
                    } catch (err) {
                        await client.query('ROLLBACK').catch(() => {});
                        throw err;
                    } finally {
                        client.release();
                    }
                }
            }
        },
        saveCreds,
        clearSession
    };
};
