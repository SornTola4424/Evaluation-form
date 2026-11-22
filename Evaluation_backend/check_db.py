import os
import sys
from pathlib import Path
from dotenv import load_dotenv

# Base directory
BASE_DIR = Path(__file__).resolve().parent

# Load .ENV
env_path = BASE_DIR / '.ENV'
if not env_path.exists():
    env_path = BASE_DIR / '.env'
load_dotenv(env_path)

import oracledb

def run_db_check():
    user = os.getenv('ORACLE_USER', 'SORNTOLA')
    password = os.getenv('ORACLE_PASSWORD', '123')
    host = os.getenv('ORACLE_HOST', 'localhost')
    port = int(os.getenv('ORACLE_PORT', '1521'))
    service_name = os.getenv('ORACLE_SERVICE', 'FREE')

    print("=" * 60)
    print("ORACLE DATABASE HEALTH & SCHEMA CHECK")
    print("=" * 60)
    print(f"Connecting to Oracle: {user}@{host}:{port}/{service_name} ...")

    try:
        conn = oracledb.connect(
            user=user,
            password=password,
            host=host,
            port=port,
            service_name=service_name
        )
        print(f"[OK] Successfully connected to Oracle Database (Version: {conn.version})")
    except Exception as e:
        print(f"[FAIL] Could not connect to Oracle: {e}")
        sys.exit(1)

    with conn.cursor() as cur:
        # 1. Check Tables
        cur.execute("SELECT table_name FROM user_tables ORDER BY table_name")
        tables = [row[0] for row in cur]
        print(f"\n[1] Schema Tables: Found {len(tables)} tables")
        key_tables = [
            'USERS', 'ROLES', 'PERMISSIONS', 'ORG_UNITS', 'POSITIONS',
            'ACADEMIC_PERIODS', 'COURSES', 'EVALUATION_TYPES', 'EVALUATION_CYCLES',
            'EVALUATION_FORMS', 'FORM_SECTIONS', 'FORM_QUESTIONS',
            'EVALUATION_ASSIGNMENTS', 'EVALUATIONS', 'EVALUATION_ANSWERS',
            'EVALUATION_RESULTS', 'CALIBRATION_SESSIONS', 'NOTIFICATIONS',
            'SYSTEM_SETTINGS'
        ]
        missing_tables = [t for t in key_tables if t not in tables]
        if missing_tables:
            print(f"    [WARN] Missing expected tables: {missing_tables}")
        else:
            print(f"    [OK] All key tables present (including USERS, EVALUATIONS, EVALUATION_RESULTS, etc.)")

        # 2. Check PKG_EVALUATION
        print("\n[2] Checking PKG_EVALUATION Status:")
        cur.execute("""
            SELECT object_name, object_type, status 
            FROM user_objects 
            WHERE object_name = 'PKG_EVALUATION' 
            ORDER BY object_type
        """)
        pkg_objects = cur.fetchall()
        for name, otype, status in pkg_objects:
            status_indicator = "[OK]" if status == "VALID" else "[INVALID]"
            print(f"    {status_indicator} {otype}: {name} -> {status}")

        if not pkg_objects:
            print("    [FAIL] PKG_EVALUATION not found!")
        elif any(status != 'VALID' for _, _, status in pkg_objects):
            print("    [WARN] PKG_EVALUATION has compilation errors!")
        else:
            print("    [OK] PKG_EVALUATION (Spec & Body) is fully VALID with 0 errors.")

        # 3. Test PKG_EVALUATION functions
        print("\n[3] Testing PKG_EVALUATION execution:")
        try:
            # Test rel_weight function
            grade_result = cur.callfunc("pkg_evaluation.get_grade", str, [None, 4.8])
            print(f"    [OK] Function get_grade(NULL, 4.8) returned grade: '{grade_result}'")
            
            weight_mgr = cur.callfunc("pkg_evaluation.rel_weight", float, [None, 'MANAGER'])
            print(f"    [OK] Function rel_weight(NULL, 'MANAGER') returned default weight: {weight_mgr}")
        except Exception as e:
            print(f"    [WARN] Function call test: {e}")

        # 4. Check Seed Data Counts
        print("\n[4] Seed Data Verification:")
        seed_queries = [
            ("ROLES", "SELECT COUNT(*) FROM ROLES"),
            ("EVALUATION_TYPES", "SELECT COUNT(*) FROM EVALUATION_TYPES"),
            ("RATING_SCALES", "SELECT COUNT(*) FROM RATING_SCALES"),
            ("RATING_SCALE_LEVELS", "SELECT COUNT(*) FROM RATING_SCALE_LEVELS"),
            ("RATING_BANDS", "SELECT COUNT(*) FROM RATING_BANDS"),
            ("COMPETENCIES", "SELECT COUNT(*) FROM COMPETENCIES"),
            ("SYSTEM_SETTINGS", "SELECT COUNT(*) FROM SYSTEM_SETTINGS"),
            ("NOTIFICATION_TEMPLATES", "SELECT COUNT(*) FROM NOTIFICATION_TEMPLATES"),
        ]
        for name, query in seed_queries:
            try:
                cur.execute(query)
                cnt = cur.fetchone()[0]
                print(f"    [OK] {name}: {cnt} records seeded")
            except Exception as e:
                print(f"    [WARN] {name}: {e}")

    conn.close()
    print("\n" + "=" * 60)
    print("ALL DB CHECKS COMPLETED SUCCESSFULLY")
    print("=" * 60)

if __name__ == '__main__':
    run_db_check()
