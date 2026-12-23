ANSWER_FIELDS = (
    'rating_value', 'option_id', 'text_value', 'number_value',
    'bool_value', 'date_value', 'comment_text',
)


def answer_rows(item, now):
    """The EVALUATION_ANSWERS rows for one answered question.

    A multiple-choice answer becomes one row per ticked option (the table's unique key is
    evaluation + question + option). Text and comment go on the first row only, so reports
    do not show them twice.
    """
    values = {field: item.get(field) for field in ANSWER_FIELDS}
    values['is_not_applicable'] = bool(item.get('is_not_applicable', False))
    values['answered_at'] = now
    for field in ('text_value', 'comment_text'):
        if isinstance(values[field], str) and not values[field].strip():
            values[field] = None

    option_ids = list(dict.fromkeys(item.get('option_ids') or []))
    if values['is_not_applicable'] or not option_ids:
        return [values]
    rows = []
    for index, option_id in enumerate(option_ids):
        row = dict(values, option_id=option_id)
        if index:
            row.update(text_value=None, comment_text=None)
        rows.append(row)
    return rows
