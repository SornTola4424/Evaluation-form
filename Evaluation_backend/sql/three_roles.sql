-- Reduce the roles to three: HR, MANAGER, STAFF.
--   HR_ADMIN  -> HR      (SUPER_ADMIN users move here too)
--   MANAGER   -> MANAGER
--   EVALUATEE -> STAFF   (EVALUATOR and VIEWER users move here too)
-- Users, their permissions and workflow steps keep their links; the old roles are then deleted.
-- Safe to run more than once.
DECLARE
  PROCEDURE ensure(p_code VARCHAR2, p_old VARCHAR2, p_name VARCHAR2, p_desc VARCHAR2) IS
    n NUMBER;
  BEGIN
    SELECT COUNT(*) INTO n FROM roles WHERE code = p_code;
    IF n = 0 THEN
      UPDATE roles SET code = p_code WHERE code = p_old;
      IF SQL%ROWCOUNT = 0 THEN
        INSERT INTO roles (code, name, description, is_system) VALUES (p_code, p_name, p_desc, 1);
      END IF;
    END IF;
    UPDATE roles SET name = p_name, description = p_desc, is_system = 1 WHERE code = p_code;
  END;

  PROCEDURE fold(p_old VARCHAR2, p_new VARCHAR2) IS
    v_new roles.id%TYPE;
  BEGIN
    SELECT id INTO v_new FROM roles WHERE code = p_new;
    FOR r IN (SELECT id FROM roles WHERE code = p_old) LOOP
      INSERT INTO user_roles (user_id, role_id, org_unit_id, granted_by, granted_at)
        SELECT ur.user_id, v_new, ur.org_unit_id, ur.granted_by, ur.granted_at
          FROM user_roles ur
         WHERE ur.role_id = r.id
           AND NOT EXISTS (SELECT 1 FROM user_roles x WHERE x.user_id = ur.user_id AND x.role_id = v_new);
      INSERT INTO role_permissions (role_id, permission_id)
        SELECT v_new, rp.permission_id
          FROM role_permissions rp
         WHERE rp.role_id = r.id
           AND NOT EXISTS (SELECT 1 FROM role_permissions x
                            WHERE x.role_id = v_new AND x.permission_id = rp.permission_id);
      UPDATE workflow_steps SET approver_role_id = v_new WHERE approver_role_id = r.id;
      DELETE FROM roles WHERE id = r.id;   -- cascades to its user_roles and role_permissions
    END LOOP;
  END;
BEGIN
  ensure('HR',      'HR_ADMIN',  'HR',      'Human resources: users, forms, cycles, results, reports and settings');
  ensure('MANAGER', 'MANAGER',   'Manager', 'Reviews and approves the team, sees team reports');
  ensure('STAFF',   'EVALUATEE', 'Staff',   'Fills in evaluations, sees own results, goals and appeals');

  fold('SUPER_ADMIN', 'HR');
  fold('ADMIN',       'HR');
  fold('HR_ADMIN',    'HR');
  fold('EVALUATOR',   'STAFF');
  fold('EVALUATEE',   'STAFF');
  fold('VIEWER',      'STAFF');

  -- Anything else that is not one of the three
  FOR r IN (SELECT code FROM roles WHERE code NOT IN ('HR', 'MANAGER', 'STAFF')) LOOP
    fold(r.code, 'STAFF');
  END LOOP;

  -- Everybody has at least STAFF
  INSERT INTO user_roles (user_id, role_id, granted_at)
    SELECT u.id, (SELECT id FROM roles WHERE code = 'STAFF'), SYS_EXTRACT_UTC(SYSTIMESTAMP)
      FROM users u
     WHERE NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id);
  COMMIT;
END;
/
