"""
Delete every user and every piece of data except the admin account and the system setup.

Kept: the admin user and its roles, ROLES, EVALUATION_TYPES, RATING_SCALES and their levels,
RATING_BANDS, SYSTEM_SETTINGS, NOTIFICATION_TEMPLATES and Django's own tables, and COMPETENCIES
and ACADEMIC_PERIODS, which no screen can create.
Everything else is emptied: users, departments, positions, forms, cycles,
evaluations, results, goals, notifications, audit logs...

Back up first. Run:  venv/bin/python khmer_reset_data.py --yes
"""
import os
import sys

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.db import connection, transaction  # noqa: E402

KEEP_TABLES = {
    'ROLES', 'EVALUATION_TYPES', 'RATING_SCALES', 'RATING_SCALE_LEVELS', 'RATING_BANDS',
    'SYSTEM_SETTINGS', 'NOTIFICATION_TEMPLATES', 'PERMISSIONS', 'ROLE_PERMISSIONS',
    'COMPETENCIES', 'ACADEMIC_PERIODS',
}
ADMIN_USERNAME = 'admin'


def delete_order(cursor):
    """Children before parents, worked out from the schema's foreign keys."""
    cursor.execute("SELECT table_name FROM user_tables")
    tables = {
        name for (name,) in cursor.fetchall()
        if name not in KEEP_TABLES and name != 'USERS'
        and not name.startswith(('AUTH_', 'DJANGO_'))
    }
    cursor.execute("""
        SELECT a.table_name, b.table_name
          FROM user_constraints a
          JOIN user_constraints b ON a.r_constraint_name = b.constraint_name
         WHERE a.constraint_type = 'R' AND a.table_name <> b.table_name
    """)
    parents_of = {t: set() for t in tables}
    for child, parent in cursor.fetchall():
        if child in tables and parent in tables:
            parents_of[child].add(parent)

    order, done = [], set()
    while len(done) < len(tables):
        # A table may go once no remaining table still references it
        ready = sorted(
            t for t in tables - done
            if not any(t in parents_of[other] for other in tables - done if other != t)
        )
        if not ready:
            raise RuntimeError(f"Cannot order the delete: {sorted(tables - done)}")
        order.extend(ready)
        done.update(ready)
    return order


def reset():
    with transaction.atomic(), connection.cursor() as cur:
        cur.execute("SELECT id FROM users WHERE username = %s", [ADMIN_USERNAME])
        row = cur.fetchone()
        if row is None:
            raise SystemExit(f"No '{ADMIN_USERNAME}' user: nothing was deleted.")
        admin_id = row[0]

        # Rows in the kept tables that point at users who are about to go
        cur.execute("UPDATE system_settings SET updated_by = NULL WHERE updated_by <> %s", [admin_id])
        cur.execute("UPDATE workflow_steps SET approver_user_id = NULL")

        for table in delete_order(cur):
            if table == 'USER_ROLES':
                cur.execute("DELETE FROM user_roles WHERE user_id <> %s", [admin_id])
                cur.execute("UPDATE user_roles SET granted_by = NULL")
            elif table == 'USER_AVATARS':
                cur.execute("DELETE FROM user_avatars WHERE user_id <> %s", [admin_id])
            else:
                cur.execute(f'DELETE FROM "{table}"')
            print(f"  emptied {table:28} ({cur.rowcount} rows)")

        cur.execute("UPDATE users SET teacher_id = NULL")
        cur.execute("DELETE FROM users WHERE id <> %s", [admin_id])
        print(f"  deleted {cur.rowcount} users, kept '{ADMIN_USERNAME}' (id {admin_id})")


if __name__ == '__main__':
    if '--yes' not in sys.argv:
        raise SystemExit(__doc__)
    reset()
    print("Done.")
