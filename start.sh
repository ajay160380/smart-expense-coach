#!/bin/bash
set -e
echo "🔄 Running pending database migrations..."
cd backend && python3 manage.py migrate --noinput && cd ..
echo "🚀 Starting BOTH Django Website and WhatsApp Bot (Baileys Lightweight Version)..."
exec supervisord -c supervisord.conf
