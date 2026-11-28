-- An SMS debit that turns out to be money lent (or a credit that was money
-- borrowed) is moved out of expenses and into loans from the review card.
-- The SMS keeps a link to the loan so it isn't treated as unhandled.

ALTER TABLE public.sms_messages DROP CONSTRAINT sms_messages_status_check;
ALTER TABLE public.sms_messages
  ADD CONSTRAINT sms_messages_status_check
    CHECK (status IN ('expense', 'review', 'income', 'ignored', 'duplicate', 'loan'));

ALTER TABLE public.sms_messages
  ADD COLUMN loan_id UUID REFERENCES public.loans(id) ON DELETE SET NULL;
