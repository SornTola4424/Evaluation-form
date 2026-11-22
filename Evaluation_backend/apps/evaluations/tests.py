from django.test import SimpleTestCase
from apps.evaluations.services.oracle_procs import OracleEvaluationProcs

class OraclePLSQLWrapperTestCase(SimpleTestCase):
    databases = {'default'}

    def test_get_grade(self):
        grade_a = OracleEvaluationProcs.get_grade(None, 4.75)
        grade_c = OracleEvaluationProcs.get_grade(None, 3.0)
        grade_e = OracleEvaluationProcs.get_grade(None, 1.2)
        self.assertEqual(grade_a, 'A')
        self.assertEqual(grade_c, 'C')
        self.assertEqual(grade_e, 'E')

    def test_rel_weight(self):
        weight = OracleEvaluationProcs.rel_weight(None, 'MANAGER')
        self.assertIsInstance(weight, float)
