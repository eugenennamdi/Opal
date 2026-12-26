#![cfg(test)]

extern crate std;

use proptest::prelude::*;
use soroban_sdk::{
    contract, contractimpl,
    testutils::{Address as _, EnvTestConfig, Events as _, Ledger as _, MuxedAddress as _},
    token, vec, Address, BytesN, Env, MuxedAddress,
};

use crate::{OpalTreasuryVault, OpalTreasuryVaultClient, VaultError, MAX_BATCH_INVOICE_IDS};

/// Minimal mock of OpenZeppelin ConfidentialToken's `deposit` entrypoint for
/// deterministic Rust unit & `proptest` fuzz verification. Verifies the exact
/// same `from.require_auth()` + `underlying.transfer(from, self, amount)` call
/// sequence as `stellar-confidential`.
#[contract]
pub struct MockConfidentialToken;

#[contractimpl]
impl MockConfidentialToken {
    pub fn __constructor(env: Env, underlying: Address) {
        env.storage()
            .instance()
            .set(&soroban_sdk::symbol_short!("asset"), &underlying);
    }

    pub fn deposit(env: Env, from: Address, to: Address, amount: i128) {
        from.require_auth();
        let underlying: Address = env
            .storage()
            .instance()
            .get(&soroban_sdk::symbol_short!("asset"))
            .unwrap();
        token::Client::new(&env, &underlying).transfer(
            &from,
            env.current_contract_address(),
            &amount,
        );
        let prev: i128 = env.storage().persistent().get(&to).unwrap_or(0);
        env.storage().persistent().set(&to, &(prev + amount));
    }

    pub fn shielded_for(env: Env, account: Address) -> i128 {
        env.storage().persistent().get(&account).unwrap_or(0)
    }
}

struct Fixture {
    env: Env,
    _admin: Address,
    treasury: Address,
    customer: Address,
    token_id: Address,
    conf_id: Address,
    vault_id: Address,
}

impl Fixture {
    fn setup(initial_customer_balance: i128) -> Self {
        let env = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        env.mock_all_auths();
        env.ledger().set_timestamp(1_765_700_000);

        let token_admin = Address::generate(&env);
        let sac = env.register_stellar_asset_contract_v2(token_admin.clone());
        let token_id = sac.address();
        let sac_admin = token::StellarAssetClient::new(&env, &token_id);

        let admin = Address::generate(&env);
        let treasury = Address::generate(&env);
        let customer = Address::generate(&env);
        if initial_customer_balance > 0 {
            sac_admin.mint(&customer, &initial_customer_balance);
        }

        let conf_id = env.register(MockConfidentialToken, (&token_id,));
        let vault_id = env.register(OpalTreasuryVault, (&admin, &treasury, &token_id, &conf_id));

        Self {
            env,
            _admin: admin,
            treasury,
            customer,
            token_id,
            conf_id,
            vault_id,
        }
    }

    fn vault(&self) -> OpalTreasuryVaultClient<'_> {
        OpalTreasuryVaultClient::new(&self.env, &self.vault_id)
    }

    fn sac(&self) -> token::Client<'_> {
        token::Client::new(&self.env, &self.token_id)
    }

    fn conf(&self) -> MockConfidentialTokenClient<'_> {
        MockConfidentialTokenClient::new(&self.env, &self.conf_id)
    }

    fn muxed(&self, id: u64) -> MuxedAddress {
        MuxedAddress::new(self.vault_id.clone(), id)
    }

    fn memo(&self, byte: u8) -> BytesN<32> {
        BytesN::from_array(&self.env, &[byte; 32])
    }
}

#[test]
fn pooled_raw_and_hosted_muxed_invoices_shield_prooflessly() {
    let f = Fixture::setup(20_000);
    let due = f.env.ledger().timestamp() + 3_600;

    // Create 3 invoices: #1001 ($3,500), #1002 ($6,500), #1003 ($5,000)
    f.vault().create_invoice(&1001, &3_500, &due, &f.memo(1));
    f.vault().create_invoice(&1002, &6_500, &due, &f.memo(2));
    f.vault().create_invoice(&1003, &5_000, &due, &f.memo(3));

    // #1001 paid via RAW universal SAC transfer directly to CAP-84 W-address
    f.sac().transfer(&f.customer, f.muxed(1001), &3_500);
    // #1002 paid in two hosted installments via pay_invoice(W-address)
    f.vault().pay_invoice(&f.customer, f.muxed(1002), &2_500);
    let inv2 = f.vault().pay_invoice(&f.customer, f.muxed(1002), &4_000);
    assert_eq!(inv2.paid_amount, 6_500);
    // #1003 paid via hosted pay_invoice
    f.vault().pay_invoice(&f.customer, f.muxed(1003), &5_000);

    // Live vault balance reconciles raw ($3,500) + hosted ($11,500) = $15,000
    assert_eq!(f.vault().vault_balance(), 15_000);

    // Shield one lump-sum payroll budget ($12,000) -> Confidential Token
    let ids = vec![&f.env, 1001_u64, 1002_u64, 1003_u64];
    let batch = f.vault().shield_to_payroll(&12_000, &ids);
    assert_eq!(batch.batch_id, 1);
    assert_eq!(batch.amount, 12_000);
    assert_eq!(batch.invoice_ids, ids);

    // Verify exact balances across SAC, Vault, and ConfidentialToken
    assert_eq!(f.vault().vault_balance(), 3_000);
    assert_eq!(f.conf().shielded_for(&f.treasury), 12_000);
    assert_eq!(f.sac().balance(&f.conf_id), 12_000);

    // Sweep remaining $3,000 tax reserve publicly
    let reserve_dest = Address::generate(&f.env);
    let after = f.vault().withdraw_public(&reserve_dest, &3_000);
    assert_eq!(after, 0);
    assert_eq!(f.sac().balance(&reserve_dest), 3_000);

    let st = f.vault().stats();
    assert_eq!(st.live_balance, 0);
    assert_eq!(st.total_collected_hosted, 11_500);
    assert_eq!(st.total_shielded, 12_000);
    assert_eq!(st.total_public_withdrawn, 3_000);
    assert_eq!(st.batch_count, 1);
}

#[test]
fn rejects_wrong_muxed_target_and_missing_id() {
    let f = Fixture::setup(5_000);
    f.vault().create_invoice(&42, &1_000, &0, &f.memo(1));

    // Plain C-address without muxed ID -> MissingInvoiceId
    let plain = MuxedAddress::from(f.vault_id.clone());
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, &plain, &1_000),
        Err(Ok(VaultError::MissingInvoiceId))
    );

    // Muxed address targeting a different contract -> InvalidMuxedTarget
    let other_contract = Address::generate(&f.env);
    let wrong = MuxedAddress::new(other_contract, 42);
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, &wrong, &1_000),
        Err(Ok(VaultError::InvalidMuxedTarget))
    );
}

#[test]
fn enforces_expiry_cancellation_overpayment_and_duplicates() {
    let f = Fixture::setup(10_000);
    let now = f.env.ledger().timestamp();

    // Invalid id / amount / past due date
    assert_eq!(
        f.vault().try_create_invoice(&0, &100, &0, &f.memo(0)),
        Err(Ok(VaultError::InvalidInvoiceId))
    );
    assert_eq!(
        f.vault().try_create_invoice(&1, &0, &0, &f.memo(0)),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault().try_create_invoice(&1, &100, &now, &f.memo(0)),
        Err(Ok(VaultError::InvalidDueDate))
    );

    // Duplicate invoice ID rejected
    f.vault()
        .create_invoice(&10, &1_000, &(now + 100), &f.memo(1));
    assert_eq!(
        f.vault()
            .try_create_invoice(&10, &1_000, &(now + 100), &f.memo(1)),
        Err(Ok(VaultError::InvoiceAlreadyExists))
    );

    // Overpayment rejected
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(10), &1_001),
        Err(Ok(VaultError::OverpaymentNotAllowed))
    );

    // Exact payment at due_at succeeds, then second payment fails as already paid
    f.env.ledger().set_timestamp(now + 100);
    f.vault().pay_invoice(&f.customer, f.muxed(10), &1_000);
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(10), &1),
        Err(Ok(VaultError::InvoiceAlreadyPaid))
    );
    assert_eq!(
        f.vault().try_cancel_invoice(&10),
        Err(Ok(VaultError::CannotCancelPaidInvoice))
    );

    // Past due_at fails as expired
    f.vault()
        .create_invoice(&11, &500, &(now + 200), &f.memo(2));
    f.env.ledger().set_timestamp(now + 201);
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(11), &500),
        Err(Ok(VaultError::InvoiceExpired))
    );

    // Cancelled invoice rejects payment
    f.vault().create_invoice(&12, &500, &0, &f.memo(3));
    f.vault().cancel_invoice(&12);
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(12), &500),
        Err(Ok(VaultError::InvoiceCancelled))
    );
}

#[test]
fn pause_and_treasury_rotation_work() {
    let f = Fixture::setup(5_000);
    f.vault().create_invoice(&7, &1_000, &0, &f.memo(7));
    f.vault().set_paused(&true);

    assert_eq!(
        f.vault().try_create_invoice(&8, &1_000, &0, &f.memo(8)),
        Err(Ok(VaultError::Paused))
    );
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(7), &1_000),
        Err(Ok(VaultError::Paused))
    );

    f.vault().set_paused(&false);
    f.vault().pay_invoice(&f.customer, f.muxed(7), &1_000);

    let new_treasury = Address::generate(&f.env);
    f.vault().set_treasury(&new_treasury);
    f.vault().shield_to_payroll(&1_000, &vec![&f.env, 7_u64]);
    assert_eq!(f.conf().shielded_for(&new_treasury), 1_000);
    assert_eq!(f.conf().shielded_for(&f.treasury), 0);
}

#[test]
#[should_panic]
fn unauthorized_shield_is_rejected() {
    let env = Env::default();
    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_id = sac.address();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let conf_id = env.register(MockConfidentialToken, (&token_id,));
    let vault_id = env.register(OpalTreasuryVault, (&admin, &treasury, &token_id, &conf_id));

    // No auth mocked -> admin.require_auth() MUST trap!
    OpalTreasuryVaultClient::new(&env, &vault_id).shield_to_payroll(&100, &vec![&env]);
}

#[test]
#[should_panic]
fn unauthorized_create_invoice_is_rejected() {
    let env = Env::default();
    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_id = sac.address();
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let conf_id = env.register(MockConfidentialToken, (&token_id,));
    let vault_id = env.register(OpalTreasuryVault, (&admin, &treasury, &token_id, &conf_id));

    OpalTreasuryVaultClient::new(&env, &vault_id).create_invoice(
        &1,
        &500,
        &0,
        &BytesN::from_array(&env, &[1; 32]),
    );
}

#[test]
fn withdraw_public_and_double_cancel_guards_hold() {
    let f = Fixture::setup(2_000);
    f.vault().create_invoice(&55, &1_000, &0, &f.memo(5));

    // Double cancellation fails cleanly with InvoiceCancelled
    f.vault().cancel_invoice(&55);
    assert_eq!(
        f.vault().try_cancel_invoice(&55),
        Err(Ok(VaultError::InvoiceCancelled))
    );

    // Fund vault via raw CAP-84 W... transfer
    f.sac().transfer(&f.customer, f.muxed(56), &1_500);
    let dest = Address::generate(&f.env);

    // Zero/negative and over-balance public withdrawals rejected without mutating state
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &0),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &1_501),
        Err(Ok(VaultError::InsufficientVaultBalance))
    );

    // Paused vault blocks public withdrawal too
    f.vault().set_paused(&true);
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &500),
        Err(Ok(VaultError::Paused))
    );
    f.vault().set_paused(&false);

    // Valid withdrawal updates balance and stats accurately
    let rem = f.vault().withdraw_public(&dest, &1_000);
    assert_eq!(rem, 500);
    assert_eq!(f.sac().balance(&dest), 1_000);
    assert_eq!(f.vault().stats().total_public_withdrawn, 1_000);
}

#[test]
fn shield_batch_rejects_excessive_invoice_ids() {
    let f = Fixture::setup(1_000);
    f.sac().transfer(&f.customer, f.muxed(1), &1_000);

    let mut too_many = soroban_sdk::Vec::new(&f.env);
    for id in 1_u64..=(MAX_BATCH_INVOICE_IDS as u64 + 1) {
        too_many.push_back(id);
    }
    assert_eq!(
        f.vault().try_shield_to_payroll(&1_000, &too_many),
        Err(Ok(VaultError::TooManyInvoiceIds))
    );

    let mut at_limit = soroban_sdk::Vec::new(&f.env);
    for id in 1_u64..=(MAX_BATCH_INVOICE_IDS as u64) {
        at_limit.push_back(id);
    }
    let batch = f.vault().shield_to_payroll(&1_000, &at_limit);
    assert_eq!(batch.invoice_ids.len(), MAX_BATCH_INVOICE_IDS);
}

#[test]
fn rejects_self_withdraw_and_self_treasury() {
    let f = Fixture::setup(10_000);
    f.sac().transfer(&f.customer, f.muxed(90), &2_000);

    // Self-transfer via withdraw_public would break vault conservation accounting
    assert_eq!(
        f.vault().try_withdraw_public(&f.vault_id, &500),
        Err(Ok(VaultError::InvalidRecipient))
    );
    assert_eq!(f.vault().stats().total_public_withdrawn, 0);
    assert_eq!(f.vault().vault_balance(), 2_000);

    // Rotating confidential treasury to the vault or token contracts would trap funds
    assert_eq!(
        f.vault().try_set_treasury(&f.vault_id),
        Err(Ok(VaultError::InvalidTreasury))
    );
    assert_eq!(
        f.vault().try_set_treasury(&f.token_id),
        Err(Ok(VaultError::InvalidTreasury))
    );
    assert_eq!(
        f.vault().try_set_treasury(&f.conf_id),
        Err(Ok(VaultError::InvalidTreasury))
    );
    assert_eq!(f.vault().get_config().treasury, f.treasury);
}

#[test]
fn rejects_paused_ops_invalid_inputs_and_emits_events() {
    let f = Fixture::setup(10_000);

    // Invalid invoice creation inputs
    assert_eq!(
        f.vault().try_create_invoice(&0, &1_000, &0, &f.memo(1)),
        Err(Ok(VaultError::InvalidInvoiceId))
    );
    assert_eq!(
        f.vault().try_create_invoice(&50, &0, &0, &f.memo(1)),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault().try_create_invoice(&50, &-100, &0, &f.memo(1)),
        Err(Ok(VaultError::InvalidAmount))
    );

    // Not-found guards
    assert_eq!(
        f.vault().try_cancel_invoice(&999),
        Err(Ok(VaultError::InvoiceNotFound))
    );
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(999), &100),
        Err(Ok(VaultError::InvoiceNotFound))
    );

    // Valid invoice creation emits InvoiceCreated event from the vault
    f.vault().create_invoice(&50, &5_000, &0, &f.memo(50));
    assert!(!f
        .env
        .events()
        .all()
        .filter_by_contract(&f.vault_id)
        .events()
        .is_empty());

    // Zero / negative amounts rejected across pay_invoice, shield_to_payroll, withdraw_public
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(50), &0),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault().try_pay_invoice(&f.customer, f.muxed(50), &-10),
        Err(Ok(VaultError::InvalidAmount))
    );
    f.vault().pay_invoice(&f.customer, f.muxed(50), &5_000);
    assert_eq!(
        f.vault().try_shield_to_payroll(&0, &vec![&f.env, 50_u64]),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault()
            .try_shield_to_payroll(&-500, &vec![&f.env, 50_u64]),
        Err(Ok(VaultError::InvalidAmount))
    );
    let dest = Address::generate(&f.env);
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &0),
        Err(Ok(VaultError::InvalidAmount))
    );
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &-1),
        Err(Ok(VaultError::InvalidAmount))
    );

    // Paused state blocks pay_invoice, shield_to_payroll, and withdraw_public
    f.vault().set_paused(&true);
    assert_eq!(
        f.vault()
            .try_shield_to_payroll(&1_000, &vec![&f.env, 50_u64]),
        Err(Ok(VaultError::Paused))
    );
    assert_eq!(
        f.vault().try_withdraw_public(&dest, &1_000),
        Err(Ok(VaultError::Paused))
    );
    f.vault().set_paused(&false);

    // Shield emits PayrollShielded and persists retrievable batch via get_batch
    let batch = f.vault().shield_to_payroll(&2_500, &vec![&f.env, 50_u64]);
    assert!(!f
        .env
        .events()
        .all()
        .filter_by_contract(&f.vault_id)
        .events()
        .is_empty());
    assert_eq!(f.vault().get_batch(&batch.batch_id), Some(batch));
    assert!(f.vault().get_batch(&999).is_none());
}

#[test]
#[should_panic]
fn unauthorized_cancel_invoice_is_rejected() {
    let f = Fixture::setup(1_000);
    f.vault().create_invoice(&77, &1_000, &0, &f.memo(77));
    f.env.mock_auths(&[]);
    f.vault().cancel_invoice(&77);
}

#[test]
#[should_panic]
fn unauthorized_withdraw_public_is_rejected() {
    let f = Fixture::setup(1_000);
    f.sac().transfer(&f.customer, f.muxed(78), &1_000);
    let dest = Address::generate(&f.env);
    f.env.mock_auths(&[]);
    f.vault().withdraw_public(&dest, &500);
}

#[test]
#[should_panic]
fn unauthorized_set_paused_is_rejected() {
    let f = Fixture::setup(0);
    f.env.mock_auths(&[]);
    f.vault().set_paused(&true);
}

#[test]
#[should_panic]
fn unauthorized_set_treasury_is_rejected() {
    let f = Fixture::setup(0);
    let new_treasury = Address::generate(&f.env);
    f.env.mock_auths(&[]);
    f.vault().set_treasury(&new_treasury);
}

#[test]
#[should_panic]
fn unauthorized_pay_invoice_is_rejected() {
    let f = Fixture::setup(1_000);
    f.vault().create_invoice(&79, &1_000, &0, &f.memo(79));
    f.env.mock_auths(&[]);
    f.vault().pay_invoice(&f.customer, f.muxed(79), &500);
}

#[test]
#[should_panic(expected = "underlying and confidential token must differ")]
fn constructor_rejects_identical_token_addresses() {
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    let admin = Address::generate(&env);
    let treasury = Address::generate(&env);
    let token_id = Address::generate(&env);
    env.register(OpalTreasuryVault, (&admin, &treasury, &token_id, &token_id));
}

#[test]
#[should_panic(expected = "treasury cannot be vault or token contract")]
fn constructor_rejects_token_as_treasury() {
    let env = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    let admin = Address::generate(&env);
    let token_id = Address::generate(&env);
    let conf_id = Address::generate(&env);
    env.register(OpalTreasuryVault, (&admin, &conf_id, &token_id, &conf_id));
}

// ---------------------------------------------------------------------------
// Property-Based Fuzzing (`proptest`) — Core Treasury Invariants
// ---------------------------------------------------------------------------

proptest! {
    #![proptest_config(ProptestConfig::with_cases(64))]

    /// Property 1: Strict conservation of funds across arbitrary interleavings
    /// of raw CAP-84 `W...` SAC deposits, hosted `pay_invoice` installments,
    /// proofless `shield_to_payroll` batches, and `withdraw_public` sweeps.
    #[test]
    fn fuzz_balance_conservation_invariant(
        raw_deposits in prop::collection::vec(1_i128..50_000_i128, 1..6),
        hosted_amounts in prop::collection::vec(1_i128..50_000_i128, 1..6),
        shield_frac_bps in 1_i128..=10_000_i128,
        withdraw_frac_bps in 0_i128..=10_000_i128,
    ) {
        let total_raw: i128 = raw_deposits.iter().sum();
        let total_hosted: i128 = hosted_amounts.iter().sum();
        let f = Fixture::setup(total_raw + total_hosted);

        // Execute raw W... transfers directly via SAC
        for (i, &amt) in raw_deposits.iter().enumerate() {
            f.sac().transfer(&f.customer, f.muxed((i as u64) + 1), &amt);
        }
        // Execute hosted pay_invoice calls
        for (i, &amt) in hosted_amounts.iter().enumerate() {
            let id = (i as u64) + 1000;
            f.vault().create_invoice(&id, &amt, &0, &f.memo(i as u8));
            f.vault().pay_invoice(&f.customer, f.muxed(id), &amt);
        }

        let live_before = f.vault().vault_balance();
        prop_assert_eq!(live_before, total_raw + total_hosted);

        // Shield a random fraction [1..10000] bps
        let shield_amt = ((live_before * shield_frac_bps) / 10_000).max(1);
        f.vault().shield_to_payroll(&shield_amt, &vec![&f.env, 1_u64, 1000_u64]);

        // Withdraw a random fraction of the remainder publicly
        let remaining = f.vault().vault_balance();
        let withdraw_amt = (remaining * withdraw_frac_bps) / 10_000;
        let sink = Address::generate(&f.env);
        if withdraw_amt > 0 {
            f.vault().withdraw_public(&sink, &withdraw_amt);
        }

        let st = f.vault().stats();
        // Conservation invariant: live + shielded + public_withdrawn == total inbound
        prop_assert_eq!(
            st.live_balance + st.total_shielded + st.total_public_withdrawn,
            total_raw + total_hosted
        );
        prop_assert_eq!(st.total_collected_hosted, total_hosted);
        prop_assert_eq!(f.conf().shielded_for(&f.treasury), shield_amt);
        prop_assert_eq!(f.sac().balance(&sink), withdraw_amt);
    }

    /// Property 2: Random installment sequences NEVER allow overpayment beyond
    /// `expected_amount`, and exact sum settles cleanly.
    #[test]
    fn fuzz_invoice_no_overpayment(
        expected in 10_i128..100_000_i128,
        attempts in prop::collection::vec(1_i128..50_000_i128, 1..10),
    ) {
        let total_attempts: i128 = attempts.iter().sum();
        let f = Fixture::setup(total_attempts);
        f.vault().create_invoice(&77, &expected, &0, &f.memo(7));

        let mut paid = 0_i128;
        for amt in attempts {
            let res = f.vault().try_pay_invoice(&f.customer, f.muxed(77), &amt);
            if paid >= expected {
                prop_assert_eq!(res, Err(Ok(VaultError::InvoiceAlreadyPaid)));
            } else if paid + amt > expected {
                prop_assert_eq!(res, Err(Ok(VaultError::OverpaymentNotAllowed)));
            } else {
                prop_assert!(res.is_ok());
                paid += amt;
            }
            let inv = f.vault().get_invoice(&77).unwrap();
            prop_assert!(inv.paid_amount <= expected);
            prop_assert_eq!(inv.paid_amount, paid);
        }
        prop_assert_eq!(f.vault().vault_balance(), paid);
    }

    /// Property 3: Expiry boundary exactness for arbitrary timestamps.
    #[test]
    fn fuzz_expiry_boundary(
        delta_due in 1_u64..100_000_u64,
        pay_offset in 0_u64..200_000_u64,
    ) {
        let f = Fixture::setup(1_000);
        let created = f.env.ledger().timestamp();
        let due_at = created + delta_due;
        f.vault().create_invoice(&99, &1_000, &due_at, &f.memo(9));

        f.env.ledger().set_timestamp(created + pay_offset);
        let res = f.vault().try_pay_invoice(&f.customer, f.muxed(99), &1_000);
        if pay_offset <= delta_due {
            prop_assert!(res.is_ok());
        } else {
            prop_assert_eq!(res, Err(Ok(VaultError::InvoiceExpired)));
        }
    }

    /// Property 4: Shielding above live vault balance always fails cleanly with
    /// zero state mutation.
    #[test]
    fn fuzz_shield_upper_bound(
        funded in 1_i128..100_000_i128,
        excess in 1_i128..100_000_i128,
    ) {
        let f = Fixture::setup(funded);
        f.sac().transfer(&f.customer, f.muxed(5), &funded);
        let res = f.vault().try_shield_to_payroll(&(funded + excess), &vec![&f.env, 5_u64]);
        prop_assert_eq!(res, Err(Ok(VaultError::InsufficientVaultBalance)));
        prop_assert_eq!(f.vault().vault_balance(), funded);
        prop_assert_eq!(f.conf().shielded_for(&f.treasury), 0);
    }
}
