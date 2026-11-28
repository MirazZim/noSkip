-- Moving an SMS expense into loans as ONE transaction. The client used to do
-- it in three requests (loan, delete expense, mark SMS); when the last one
-- failed, the loan had already changed and the expense was already gone.
-- Now it all happens or none of it does.
--
-- p_add_to: an open "lent" loan to top up instead of creating a new one.
-- Returns what Undo needs: { loan_id, created, before_amount, before_note }.

CREATE OR REPLACE FUNCTION public.move_sms_expense_to_loan(
  p_expense_id UUID,
  p_person     TEXT,
  p_amount     NUMERIC,
  p_loan_date  DATE,
  p_due_date   DATE DEFAULT NULL,
  p_add_to     UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_expense public.expenses;
  v_sms     public.sms_messages;
  v_loan    public.loans;
  v_source  TEXT;
  v_line    TEXT;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be above zero';
  END IF;
  IF coalesce(trim(p_person), '') = '' THEN
    RAISE EXCEPTION 'Who was it?';
  END IF;

  SELECT * INTO v_expense FROM public.expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found';
  END IF;

  IF v_expense.sms_message_id IS NOT NULL THEN
    SELECT * INTO v_sms FROM public.sms_messages WHERE id = v_expense.sms_message_id;
  END IF;
  v_source := concat_ws(' · ', v_sms.merchant, v_sms.provider);

  IF p_add_to IS NOT NULL THEN
    SELECT * INTO v_loan FROM public.loans
     WHERE id = p_add_to AND user_id = v_expense.user_id
       AND direction = 'lent' AND NOT coalesce(is_paid, false)
     FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'That loan is gone or already paid';
    END IF;
    v_line := '+' || p_amount::TEXT || ' on ' || p_loan_date::TEXT
              || CASE WHEN v_source <> '' THEN ' (' || v_source || ')' ELSE '' END;
    UPDATE public.loans
       SET amount = amount + p_amount,
           note   = CASE WHEN coalesce(note, '') = '' THEN v_line ELSE note || E'\n' || v_line END
     WHERE id = v_loan.id;
  ELSE
    INSERT INTO public.loans (user_id, person_name, amount, direction, loan_date, due_date, note)
    VALUES (v_expense.user_id, trim(p_person), p_amount, 'lent', p_loan_date, p_due_date,
            concat_ws(' · ', nullif(v_source, ''), 'from SMS'))
    RETURNING * INTO v_loan;
  END IF;

  DELETE FROM public.expenses WHERE id = v_expense.id;

  IF v_sms.id IS NOT NULL THEN
    UPDATE public.sms_messages
       SET status = 'loan', expense_id = NULL, loan_id = v_loan.id
     WHERE id = v_sms.id;
  END IF;

  RETURN jsonb_build_object(
    'loan_id', v_loan.id,
    'created', p_add_to IS NULL,
    'before_amount', CASE WHEN p_add_to IS NULL THEN NULL ELSE v_loan.amount END,
    'before_note',   CASE WHEN p_add_to IS NULL THEN NULL ELSE v_loan.note END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.move_sms_expense_to_loan(UUID, TEXT, NUMERIC, DATE, DATE, UUID) TO authenticated;
