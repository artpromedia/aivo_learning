"""Hand-written Python twins of frozen TypeScript wire contracts.

Each module here restates ONE @aivo/* contract package's shapes as pydantic
models. A parity test loads the generated JSON Schema artifacts and pins the
Python restatement equal to them, so a drift on either side fails CI (the
same twin-literal pattern used by
model-serving-svc/tests/test_contract_parity.py and
tests/test_tutor_agent_contract_parity.py).
"""
