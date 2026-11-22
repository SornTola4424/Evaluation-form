import re
import logging
from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError

logger = logging.getLogger(__name__)

try:
    from django_ratelimit.exceptions import Ratelimited
except ImportError:
    Ratelimited = None

class PayloadTooLargeException(APIException):
    status_code = status.HTTP_413_REQUEST_ENTITY_TOO_LARGE
    default_detail = "Uploaded file or image exceeds maximum allowed size."
    default_code = "payload_too_large"

def parse_oracle_error(exc):
    """
    Parse an oracledb DatabaseError or Django DatabaseError wrapping Oracle.
    ORA-20001 to ORA-20031 -> ValidationError (HTTP 400)
    ORA-20040 to ORA-20041 -> PayloadTooLargeException (HTTP 413)
    """
    msg = str(exc)
    match = re.search(r'ORA-(20\d{3}):\s*(.*?)(?:\n|ORA-|$)', msg)
    if match:
        code_num = int(match.group(1))
        message = match.group(2).strip()
        if 20001 <= code_num <= 20031:
            return ValidationError(message)
        elif code_num in (20040, 20041):
            return PayloadTooLargeException(f"{message} (ORA-{code_num})")
        else:
            return ValidationError(f"{message} (ORA-{code_num})")
    return None

def custom_exception_handler(exc, context):
    """
    Standard error envelope for the API:
    {
        "error": "Error message string",
        "code": 400,
        "success": false,
        "details": {...}
    }
    """
    # 1. Handle Rate Limiting
    if Ratelimited and isinstance(exc, Ratelimited):
        return Response({
            "error": "Too many login attempts. Please wait a minute before trying again.",
            "code": status.HTTP_429_TOO_MANY_REQUESTS,
            "success": False,
            "details": {"ratelimited": True}
        }, status=status.HTTP_429_TOO_MANY_REQUESTS)

    # 2. Check if this is an Oracle DatabaseError that needs translation
    ora_exc = parse_oracle_error(exc)
    if ora_exc is not None:
        exc = ora_exc

    response = exception_handler(exc, context)

    if response is not None:
        details = response.data
        if isinstance(details, dict):
            message = details.get('detail')
            if not message or not isinstance(message, str):
                first_val = next(iter(details.values()), None)
                if isinstance(first_val, list) and first_val:
                    message = str(first_val[0])
                elif isinstance(first_val, str):
                    message = first_val
                else:
                    message = "A validation or request error occurred."
        elif isinstance(details, list):
            message = details[0] if details and isinstance(details[0], str) else "Validation failed"
        else:
            message = str(details)

        response.data = {
            "error": message,
            "code": response.status_code,
            "success": False,
            "details": details
        }
        return response
    else:
        # Check if exc was an unhandled Oracle or database error
        msg = str(exc)
        if "ORA-" in msg:
            ora_match = re.search(r'ORA-\d+:\s*(.*?)(?:\n|$)', msg)
            clean_msg = ora_match.group(1).strip() if ora_match else msg
            return Response({
                "error": clean_msg,
                "code": 400,
                "success": False,
                "details": {"oracle_raw": msg}
            }, status=status.HTTP_400_BAD_REQUEST)

        logger.exception("Unhandled server exception: %s", exc)
        return Response({
            "error": str(exc),
            "code": 500,
            "success": False,
            "details": None
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
