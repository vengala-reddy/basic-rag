CREATE TABLE accounts(
    id BIGSERIAL PRIMARY KEY,
    owner VARCHAR(100) NOT NULL UNIQUE,
    balance NUMERIC(19, 4) NOT NULL CHECK (balance >= 0),
    currency CHAR(3) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE payments(
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL REFERENCES accounts(id),
    amount NUMERIC(19, 4) NOT NULL CHECK (amount > 0),
    currency CHAR(3) NOT NULL,
    status VARCHAR(20) NOT NULL,
    version     BIGINT NOT NULL DEFAULT 0
);

CREATE INDEX idx_payments_account_id ON payments(account_id);

INSERT INTO accounts(owner, balance, currency) VALUES ('default_owner', 0, 'USD');
