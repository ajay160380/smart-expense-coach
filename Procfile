release: cd backend && python manage.py migrate --noinput && python manage.py createcachetable
web: cd backend && gunicorn expense_project.wsgi:application -c gunicorn.conf.py
