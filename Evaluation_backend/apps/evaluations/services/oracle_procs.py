import logging
from django.db import connection, transaction
from rest_framework.exceptions import ValidationError
from apps.common.exceptions import parse_oracle_error, PayloadTooLargeException

logger = logging.getLogger(__name__)

def handle_oracle_db_error(func):
    """
    Decorator that intercepts oracledb / Django DatabaseError and translates
    ORA-20001..20031 to DRF ValidationError and ORA-20040..20041 to HTTP 413.
    """
    def wrapper(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except Exception as exc:
            parsed = parse_oracle_error(exc)
            if parsed is not None:
                raise parsed
            logger.exception("Oracle error during PL/SQL execution: %s", exc)
            raise exc
    return wrapper

class OracleEvaluationProcs:
    """
    Thin service wrappers around SORNTOLA.PKG_EVALUATION stored procedures and functions.
    All state-modifying operations are wrapped in transaction.atomic().
    """

    @classmethod
    @handle_oracle_db_error
    def in_scope(cls, cycle_id: int, org_unit_id: int | None = None, position_id: int | None = None) -> bool:
        """
        Calls FUNCTION SORNTOLA.pkg_evaluation.in_scope
        Returns True if in scope (1), False otherwise (0).
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            result = raw_cur.callfunc(
                "SORNTOLA.pkg_evaluation.in_scope",
                int,
                [cycle_id, org_unit_id, position_id]
            )
            return bool(result)

    @classmethod
    @handle_oracle_db_error
    def get_grade(cls, cycle_id: int | None, score: float) -> str:
        """
        Calls FUNCTION SORNTOLA.pkg_evaluation.get_grade(cycle_id, score)
        Returns grade code string (e.g. 'A', 'B', 'C', 'D', 'E').
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            return raw_cur.callfunc(
                "SORNTOLA.pkg_evaluation.get_grade",
                str,
                [cycle_id, float(score)]
            )

    @classmethod
    @handle_oracle_db_error
    def rel_weight(cls, cycle_id: int | None, relationship_type: str) -> float:
        """
        Calls FUNCTION SORNTOLA.pkg_evaluation.rel_weight(cycle_id, rel)
        Returns weight as float.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            return raw_cur.callfunc(
                "SORNTOLA.pkg_evaluation.rel_weight",
                float,
                [cycle_id, relationship_type]
            )

    @classmethod
    @handle_oracle_db_error
    @transaction.atomic
    def generate_assignments(cls, cycle_id: int) -> int:
        """
        Calls FUNCTION SORNTOLA.pkg_evaluation.generate_assignments(cycle_id)
        Returns number of assignments created.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            count = raw_cur.callfunc(
                "SORNTOLA.pkg_evaluation.generate_assignments",
                int,
                [cycle_id]
            )
            return count

    @classmethod
    @handle_oracle_db_error
    @transaction.atomic
    def submit_evaluation(cls, evaluation_id: int) -> None:
        """
        Calls PROCEDURE SORNTOLA.pkg_evaluation.submit_evaluation(evaluation_id)
        Validates answers, computes section & total scores, and marks SUBMITTED.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            raw_cur.callproc(
                "SORNTOLA.pkg_evaluation.submit_evaluation",
                [evaluation_id]
            )

    @classmethod
    @handle_oracle_db_error
    @transaction.atomic
    def calculate_results(cls, cycle_id: int) -> None:
        """
        Calls PROCEDURE SORNTOLA.pkg_evaluation.calculate_results(cycle_id)
        Aggregates all submitted evaluations for the cycle into EVALUATION_RESULTS.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            raw_cur.callproc(
                "SORNTOLA.pkg_evaluation.calculate_results",
                [cycle_id]
            )

    @classmethod
    @handle_oracle_db_error
    @transaction.atomic
    def apply_calibration(
        cls,
        session_id: int,
        result_id: int,
        new_score: float,
        reason: str,
        user_id: int
    ) -> None:
        """
        Calls PROCEDURE SORNTOLA.pkg_evaluation.apply_calibration
        Records calibration adjustment and updates result score/grade.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            raw_cur.callproc(
                "SORNTOLA.pkg_evaluation.apply_calibration",
                [session_id, result_id, float(new_score), reason, user_id]
            )

    @classmethod
    @handle_oracle_db_error
    @transaction.atomic
    def publish_results(cls, cycle_id: int) -> None:
        """
        Calls PROCEDURE SORNTOLA.pkg_evaluation.publish_results(cycle_id)
        Publishes cycle results and dispatches in-app notifications.
        """
        with connection.cursor() as cur:
            raw_cur = getattr(cur, 'cursor', cur)
            raw_cur.callproc(
                "SORNTOLA.pkg_evaluation.publish_results",
                [cycle_id]
            )
