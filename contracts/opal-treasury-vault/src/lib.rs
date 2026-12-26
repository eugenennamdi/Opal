#![no_std]

//! # OpalTreasuryVault (Protocol 30 / `soroban-sdk 30.0.0`)
//!
//! Single-contract business treasury that unifies:
//! 1. **Public, zero-friction customer invoicing via Protocol 30 CAP-84 muxed
//!    contract addresses (`W...`):** unlimited unique invoice deposit addresses
//!    routing into one `C...` vault contract (supporting BOTH raw universal
//!    `SAC.transfer(to: W...)` and hosted `pay_invoice(from, to: MuxedAddress, amount)`).
//! 2. **Proofless treasury-to-payroll shielding:** reconciles against the vault's
//!    live SEP-41/SAC token balance (so raw `W...` deposits and hosted payments
//!    never desync) and calls `ConfidentialToken.deposit(vault -> treasury, amount)`
//!    on-chain, recording a linked `ShieldBatch` audit trail for the Auditor Portal.

use soroban_sdk::{
    auth::{ContractContext, InvokerContractAuthEntry, SubContractInvocation},
    contract, contractclient, contracterror, contractevent, contractimpl, contractmeta,
    contracttype, symbol_short, token, vec, Address, BytesN, Env, IntoVal, MuxedAddress, Vec,
};

contractmeta!(key = "name", val = "OpalTreasuryVault");
contractmeta!(key = "binver", val = "0.1.1");
contractmeta!(key = "source_repo", val = "github:eugenennamdi/opal");
contractmeta!(
    key = "desc",
    val = "Protocol 30 CAP-84 muxed invoicing bridged prooflessly to OpenZeppelin Confidential Tokens"
);

const INSTANCE_TTL_THRESHOLD: u32 = 17_280; // ~1 day of ledgers
const INSTANCE_TTL_BUMP: u32 = 518_400; // ~30 days of ledgers
const PERSISTENT_TTL_THRESHOLD: u32 = 17_280;
const PERSISTENT_TTL_BUMP: u32 = 518_400;
/// Upper bound on invoice IDs recorded inside a single persistent `ShieldBatch`
/// so ledger entry sizes remain bounded on Soroban.
pub const MAX_BATCH_INVOICE_IDS: u32 = 64;

#[contractclient(name = "ConfidentialTokenClient")]
pub trait ConfidentialTokenInterface {
    fn deposit(e: Env, from: Address, to: Address, amount: i128);
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum VaultError {
    NotInitialized = 1,
    Paused = 2,
    InvalidInvoiceId = 3,
    InvalidAmount = 4,
    InvalidDueDate = 5,
    InvoiceAlreadyExists = 6,
    InvoiceNotFound = 7,
    InvoiceCancelled = 8,
    InvoiceExpired = 9,
    InvoiceAlreadyPaid = 10,
    OverpaymentNotAllowed = 11,
    InvalidMuxedTarget = 12,
    MissingInvoiceId = 13,
    InsufficientVaultBalance = 14,
    CannotCancelPaidInvoice = 15,
    Overflow = 16,
    TooManyInvoiceIds = 17,
    InvalidRecipient = 18,
    InvalidTreasury = 19,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultConfig {
    pub admin: Address,
    pub treasury: Address,
    pub underlying: Address,
    pub confidential_token: Address,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Invoice {
    pub id: u64,
    pub memo_hash: BytesN<32>,
    pub expected_amount: i128,
    pub paid_amount: i128,
    pub due_at: u64,
    pub created_at: u64,
    pub cancelled: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShieldBatch {
    pub batch_id: u64,
    pub treasury: Address,
    pub amount: i128,
    pub invoice_ids: Vec<u64>,
    pub shielded_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultStats {
    pub live_balance: i128,
    pub total_collected_hosted: i128,
    pub total_shielded: i128,
    pub total_public_withdrawn: i128,
    pub batch_count: u64,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Config,
    Paused,
    TotalCollectedHosted,
    TotalShielded,
    TotalPublicWithdrawn,
    BatchCount,
    Invoice(u64),
    Batch(u64),
}

#[contractevent]
pub struct InvoiceCreated {
    #[topic]
    pub invoice_id: u64,
    pub expected_amount: i128,
    pub due_at: u64,
    pub memo_hash: BytesN<32>,
}

#[contractevent]
pub struct InvoiceCancelled {
    #[topic]
    pub invoice_id: u64,
}

#[contractevent]
pub struct InvoicePaid {
    #[topic]
    pub invoice_id: u64,
    pub payer: Address,
    pub amount: i128,
    pub total_paid: i128,
    pub paid_at: u64,
}

#[contractevent]
pub struct PayrollShielded {
    #[topic]
    pub batch_id: u64,
    pub treasury: Address,
    pub amount: i128,
    pub invoice_ids: Vec<u64>,
    pub vault_balance_after: i128,
}

#[contractevent]
pub struct PublicWithdrawn {
    pub to: Address,
    pub amount: i128,
    pub vault_balance_after: i128,
}

#[contractevent]
pub struct PauseChanged {
    pub paused: bool,
}

#[contractevent]
pub struct TreasuryRotated {
    pub old_treasury: Address,
    pub new_treasury: Address,
}

#[contract]
pub struct OpalTreasuryVault;

#[contractimpl]
impl OpalTreasuryVault {
    /// Initializes the single company treasury vault bound to its underlying
    /// SEP-41/SAC token and OpenZeppelin Confidential Token contract.
    pub fn __constructor(
        env: Env,
        admin: Address,
        treasury: Address,
        underlying: Address,
        confidential_token: Address,
    ) {
        assert!(
            treasury != env.current_contract_address()
                && treasury != underlying
                && treasury != confidential_token,
            "treasury cannot be vault or token contract"
        );
        assert!(
            underlying != confidential_token,
            "underlying and confidential token must differ"
        );
        let cfg = VaultConfig {
            admin,
            treasury,
            underlying,
            confidential_token,
        };
        env.storage().instance().set(&DataKey::Config, &cfg);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage()
            .instance()
            .set(&DataKey::TotalCollectedHosted, &0_i128);
        env.storage()
            .instance()
            .set(&DataKey::TotalShielded, &0_i128);
        env.storage()
            .instance()
            .set(&DataKey::TotalPublicWithdrawn, &0_i128);
        env.storage().instance().set(&DataKey::BatchCount, &0_u64);
        bump_instance(&env);
    }

    /// Registers a numbered invoice backed by this vault's CAP-84 `W...` muxed
    /// address (`id` = 64-bit muxed ID).
    pub fn create_invoice(
        env: Env,
        id: u64,
        expected_amount: i128,
        due_at: u64,
        memo_hash: BytesN<32>,
    ) -> Result<Invoice, VaultError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();
        require_not_paused(&env)?;

        if id == 0 {
            return Err(VaultError::InvalidInvoiceId);
        }
        if expected_amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        let now = env.ledger().timestamp();
        if due_at != 0 && due_at <= now {
            return Err(VaultError::InvalidDueDate);
        }

        let key = DataKey::Invoice(id);
        if env.storage().persistent().has(&key) {
            return Err(VaultError::InvoiceAlreadyExists);
        }

        let invoice = Invoice {
            id,
            memo_hash: memo_hash.clone(),
            expected_amount,
            paid_amount: 0,
            due_at,
            created_at: now,
            cancelled: false,
        };
        env.storage().persistent().set(&key, &invoice);
        bump_persistent(&env, &key);
        bump_instance(&env);

        InvoiceCreated {
            invoice_id: id,
            expected_amount,
            due_at,
            memo_hash,
        }
        .publish(&env);

        Ok(invoice)
    }

    /// Cancels an unpaid invoice so hosted checkout rejects late payments.
    pub fn cancel_invoice(env: Env, id: u64) -> Result<(), VaultError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();

        let key = DataKey::Invoice(id);
        let mut invoice: Invoice = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(VaultError::InvoiceNotFound)?;
        if invoice.paid_amount > 0 {
            return Err(VaultError::CannotCancelPaidInvoice);
        }
        if invoice.cancelled {
            return Err(VaultError::InvoiceCancelled);
        }
        invoice.cancelled = true;
        env.storage().persistent().set(&key, &invoice);
        bump_persistent(&env, &key);
        bump_instance(&env);

        InvoiceCancelled { invoice_id: id }.publish(&env);
        Ok(())
    }

    /// Hosted invoice payment entrypoint accepting a Protocol 30 CAP-84
    /// `MuxedAddress` (`W...`). Enforces expiry, cancellation, and overpayment
    /// checks on-chain, then forwards the underlying SAC transfer directly to
    /// `to` so SAC ALSO emits `to_muxed_id = invoice_id` uniformly with raw
    /// wallet transfers.
    pub fn pay_invoice(
        env: Env,
        from: Address,
        to: MuxedAddress,
        amount: i128,
    ) -> Result<Invoice, VaultError> {
        from.require_auth();
        require_not_paused(&env)?;

        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        let self_addr = env.current_contract_address();
        if to.address() != self_addr {
            return Err(VaultError::InvalidMuxedTarget);
        }
        let invoice_id = to.id().ok_or(VaultError::MissingInvoiceId)?;

        let key = DataKey::Invoice(invoice_id);
        let mut invoice: Invoice = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(VaultError::InvoiceNotFound)?;

        if invoice.cancelled {
            return Err(VaultError::InvoiceCancelled);
        }
        let now = env.ledger().timestamp();
        if invoice.due_at != 0 && now > invoice.due_at {
            return Err(VaultError::InvoiceExpired);
        }
        if invoice.paid_amount >= invoice.expected_amount {
            return Err(VaultError::InvoiceAlreadyPaid);
        }
        let new_paid = invoice
            .paid_amount
            .checked_add(amount)
            .ok_or(VaultError::Overflow)?;
        if new_paid > invoice.expected_amount {
            return Err(VaultError::OverpaymentNotAllowed);
        }

        let prev_hosted: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalCollectedHosted)
            .unwrap_or(0);
        let next_hosted = prev_hosted
            .checked_add(amount)
            .ok_or(VaultError::Overflow)?;

        let cfg = load_config(&env)?;

        // Checks-Effects-Interactions: commit state transitions before external SAC transfer
        invoice.paid_amount = new_paid;
        env.storage().persistent().set(&key, &invoice);
        bump_persistent(&env, &key);
        env.storage()
            .instance()
            .set(&DataKey::TotalCollectedHosted, &next_hosted);
        bump_instance(&env);

        let sac = token::Client::new(&env, &cfg.underlying);
        sac.transfer(&from, &to, &amount);

        InvoicePaid {
            invoice_id,
            payer: from,
            amount,
            total_paid: new_paid,
            paid_at: now,
        }
        .publish(&env);

        Ok(invoice)
    }

    /// Reconciles against the vault's actual live SAC balance (covering both
    /// passive raw `W...` SAC transfers and hosted `pay_invoice` settlements)
    /// and prooflessly shields a lump-sum payroll budget into the company's
    /// OpenZeppelin Confidential Token balance.
    pub fn shield_to_payroll(
        env: Env,
        amount: i128,
        invoice_ids: Vec<u64>,
    ) -> Result<ShieldBatch, VaultError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();
        require_not_paused(&env)?;

        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }
        if invoice_ids.len() > MAX_BATCH_INVOICE_IDS {
            return Err(VaultError::TooManyInvoiceIds);
        }

        let self_addr = env.current_contract_address();
        let sac = token::Client::new(&env, &cfg.underlying);
        let live_bal = sac.balance(&self_addr);
        if live_bal < amount {
            return Err(VaultError::InsufficientVaultBalance);
        }

        let batch_id = env
            .storage()
            .instance()
            .get::<DataKey, u64>(&DataKey::BatchCount)
            .unwrap_or(0)
            .checked_add(1)
            .ok_or(VaultError::Overflow)?;

        let prev_shielded: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalShielded)
            .unwrap_or(0);
        let next_shielded = prev_shielded
            .checked_add(amount)
            .ok_or(VaultError::Overflow)?;

        // Checks-Effects-Interactions: commit batch counters & record before external deposit
        env.storage()
            .instance()
            .set(&DataKey::BatchCount, &batch_id);
        env.storage()
            .instance()
            .set(&DataKey::TotalShielded, &next_shielded);

        let batch = ShieldBatch {
            batch_id,
            treasury: cfg.treasury.clone(),
            amount,
            invoice_ids: invoice_ids.clone(),
            shielded_at: env.ledger().timestamp(),
        };
        let batch_key = DataKey::Batch(batch_id);
        env.storage().persistent().set(&batch_key, &batch);
        bump_persistent(&env, &batch_key);
        bump_instance(&env);

        // Authorize the nested `underlying.transfer(vault -> conf_token, amount)`
        // that `ConfidentialToken::deposit` executes on our behalf.
        env.authorize_as_current_contract(vec![
            &env,
            InvokerContractAuthEntry::Contract(SubContractInvocation {
                context: ContractContext {
                    contract: cfg.underlying.clone(),
                    fn_name: symbol_short!("transfer"),
                    args: (self_addr.clone(), cfg.confidential_token.clone(), amount)
                        .into_val(&env),
                },
                sub_invocations: vec![&env],
            }),
        ]);

        let conf = ConfidentialTokenClient::new(&env, &cfg.confidential_token);
        conf.deposit(&self_addr, &cfg.treasury, &amount);

        let bal_after = sac.balance(&self_addr);
        PayrollShielded {
            batch_id,
            treasury: cfg.treasury,
            amount,
            invoice_ids,
            vault_balance_after: bal_after,
        }
        .publish(&env);

        Ok(batch)
    }

    /// Withdraws unshielded public surplus (e.g., operating reserves or taxes)
    /// from the vault to a designated public address.
    pub fn withdraw_public(env: Env, to: Address, amount: i128) -> Result<i128, VaultError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();
        require_not_paused(&env)?;

        if amount <= 0 {
            return Err(VaultError::InvalidAmount);
        }

        let self_addr = env.current_contract_address();
        if to == self_addr {
            return Err(VaultError::InvalidRecipient);
        }
        let sac = token::Client::new(&env, &cfg.underlying);
        if sac.balance(&self_addr) < amount {
            return Err(VaultError::InsufficientVaultBalance);
        }

        let prev: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalPublicWithdrawn)
            .unwrap_or(0);
        let next = prev.checked_add(amount).ok_or(VaultError::Overflow)?;

        // Checks-Effects-Interactions: commit accounting update before external SAC transfer
        env.storage()
            .instance()
            .set(&DataKey::TotalPublicWithdrawn, &next);
        bump_instance(&env);

        sac.transfer(&self_addr, &to, &amount);

        let bal_after = sac.balance(&self_addr);
        PublicWithdrawn {
            to,
            amount,
            vault_balance_after: bal_after,
        }
        .publish(&env);

        Ok(bal_after)
    }

    /// Emergency circuit breaker controlled by the vault admin.
    pub fn set_paused(env: Env, paused: bool) -> Result<(), VaultError> {
        let cfg = load_config(&env)?;
        cfg.admin.require_auth();
        env.storage().instance().set(&DataKey::Paused, &paused);
        bump_instance(&env);
        PauseChanged { paused }.publish(&env);
        Ok(())
    }

    /// Rotates the confidential treasury destination account (e.g., migrating
    /// to a new corporate treasury key or multi-sig contract).
    pub fn set_treasury(env: Env, new_treasury: Address) -> Result<(), VaultError> {
        let mut cfg = load_config(&env)?;
        cfg.admin.require_auth();
        if new_treasury == env.current_contract_address()
            || new_treasury == cfg.underlying
            || new_treasury == cfg.confidential_token
        {
            return Err(VaultError::InvalidTreasury);
        }
        let old_treasury = cfg.treasury;
        cfg.treasury = new_treasury.clone();
        env.storage().instance().set(&DataKey::Config, &cfg);
        bump_instance(&env);
        TreasuryRotated {
            old_treasury,
            new_treasury,
        }
        .publish(&env);
        Ok(())
    }

    pub fn get_config(env: Env) -> Result<VaultConfig, VaultError> {
        load_config(&env)
    }

    pub fn get_invoice(env: Env, id: u64) -> Option<Invoice> {
        env.storage().persistent().get(&DataKey::Invoice(id))
    }

    pub fn get_batch(env: Env, batch_id: u64) -> Option<ShieldBatch> {
        env.storage().persistent().get(&DataKey::Batch(batch_id))
    }

    pub fn vault_balance(env: Env) -> Result<i128, VaultError> {
        let cfg = load_config(&env)?;
        Ok(token::Client::new(&env, &cfg.underlying).balance(&env.current_contract_address()))
    }

    pub fn stats(env: Env) -> Result<VaultStats, VaultError> {
        let cfg = load_config(&env)?;
        let live_balance =
            token::Client::new(&env, &cfg.underlying).balance(&env.current_contract_address());
        Ok(VaultStats {
            live_balance,
            total_collected_hosted: env
                .storage()
                .instance()
                .get(&DataKey::TotalCollectedHosted)
                .unwrap_or(0),
            total_shielded: env
                .storage()
                .instance()
                .get(&DataKey::TotalShielded)
                .unwrap_or(0),
            total_public_withdrawn: env
                .storage()
                .instance()
                .get(&DataKey::TotalPublicWithdrawn)
                .unwrap_or(0),
            batch_count: env
                .storage()
                .instance()
                .get(&DataKey::BatchCount)
                .unwrap_or(0),
            paused: env
                .storage()
                .instance()
                .get(&DataKey::Paused)
                .unwrap_or(false),
        })
    }
}

fn load_config(env: &Env) -> Result<VaultConfig, VaultError> {
    env.storage()
        .instance()
        .get(&DataKey::Config)
        .ok_or(VaultError::NotInitialized)
}

fn require_not_paused(env: &Env) -> Result<(), VaultError> {
    if env
        .storage()
        .instance()
        .get(&DataKey::Paused)
        .unwrap_or(false)
    {
        return Err(VaultError::Paused);
    }
    Ok(())
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_TTL_THRESHOLD, INSTANCE_TTL_BUMP);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_TTL_THRESHOLD, PERSISTENT_TTL_BUMP);
}

#[cfg(test)]
mod test;
