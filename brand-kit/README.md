# Opal Brand Kit

**Opaque on-chain. Crystal-clear with the right key.**

Official vector marks, social assets, design tokens, and visual guidelines for **Opal** (confidential business payroll and CAP-84 muxed invoicing on Stellar Protocol 30).

![Opal OpenGraph Hero](social/og-opal.jpg)

---

## Brand Metaphor: Opal Optics = Cryptographic Truth

Real precious opal is **not** a faceted diamond. It is an amorphous lattice of silica spheres that appears opaque from outside until light enters at the exact Bragg diffraction angle, revealing luminous internal clarity.

The **`04A · Aperture Monolith`** mark encodes Opal's exact Stellar Protocol 30 architecture:
- **Outer Superellipse Monolith (`k = 13.6`):** One sealed `OpalTreasuryVault` Soroban contract (`C_vault`) holding unlimited CAP-84 deposit addresses.
- **Primary Aperture (`26.6°` / `1:2` optical shear):** Selective disclosure — employees prove an exact salary payment without exposing total savings or coworkers.
- **Detached Parallel Refraction Blade (`2.2u` channel gap):** The read-only Auditor View channel (`v_aud_s`), physically separated from spend authority so the mark preserves its dual-channel meaning even in **1-color monochrome black** down to `16×16px`.

---

## Logo Assets (`logos/`)

| Asset | Preview | Usage |
|---|---|---|
| [`opal-mark-obsidian.svg`](logos/opal-mark-obsidian.svg) | <img src="logos/opal-mark-obsidian.svg" width="36" alt="Opal Obsidian Mark" /> | Primary mark on light Cold Porcelain / White surfaces |
| [`opal-mark-porcelain.svg`](logos/opal-mark-porcelain.svg) | <img src="logos/opal-mark-porcelain.svg" width="36" alt="Opal Porcelain Mark" /> | Inverted mark on dark Volcanic Obsidian surfaces |
| [`opal-mark-mono.svg`](logos/opal-mark-mono.svg) | <img src="logos/opal-mark-mono.svg" width="36" alt="Opal 1-Color Monochrome Mark" /> | 1-color monochrome knockout (`evenodd`) for print, metal, and stamps |
| [`opal-mark-glass.svg`](logos/opal-mark-glass.svg) | <img src="logos/opal-mark-glass.svg" width="36" alt="Opal Optical Glass Mark" /> | Translucent optical glass badge for showcase materials |
| [`opal-wordmark-dark.svg`](logos/opal-wordmark-dark.svg) | <img src="logos/opal-wordmark-dark.svg" height="28" alt="Opal Dark Wordmark" /> | Horizontal lockup on light surfaces |
| [`opal-wordmark-light.svg`](logos/opal-wordmark-light.svg) | <img src="logos/opal-wordmark-light.svg" height="28" alt="Opal Light Wordmark" /> | Horizontal lockup on dark obsidian surfaces |
| [`opal-construction-grid.svg`](logos/opal-construction-grid.svg) | — | Mathematical `32×32` superellipse & `26.6°` shear blueprint |

---

## Master Brand Guidelines Board

![Opal 3x3 Brand Guidelines Master Board](social/opal-brand-guidelines-board.jpg)

---

## Color & Material Tokens (`tokens.json`)

Opal uses **one** cool mineral neutral scale paired with **one** locked brand accent (**Opal Viridian**). Machine-readable tokens live in [`tokens.json`](tokens.json).

| Swatch | Token | Hex | Role & Contrast |
|---|---|---|---|
| **Volcanic Obsidian** | `--color-ink` | `#0B0D11` | Primary ink, monolith mark, primary buttons, bearer certificates (`19.5:1` on white) |
| **Cold Porcelain** | `--color-frame` | `#F2F4F7` | Outer workspace rail and architectural frame |
| **Optical White** | `--color-canvas` | `#FFFFFF` | High-legibility ledger rows, invoices, and financial balances |
| **Mineral Mist** | `--color-surface-subtle` | `#F7F9FB` | Input tracks, summary wells, hover surfaces |
| **Graphite Secondary** | `--color-ink-secondary` | `#475467` | Body copy (`7.3:1` WCAG AAA) |
| **Quartz Muted** | `--color-ink-muted` | `#667085` | Labels, timestamps, metadata (`4.9:1` WCAG AA) |
| **Opal Viridian** | `--color-opal` | `#0A6B63` | Locked brand accent: decrypted Auditor amounts & verified ZK proofs (`6.2:1` AA+) |
| **Viridian Specular** | `--color-opal-bright` | `#14B8A6` | Refractive highlight strictly on dark Obsidian surfaces (`8.7:1` on `#0B0D11`) |
| **Viridian Wash** | `--color-opal-surface` | `#EDF7F6` | Soft unlocked Auditor lens wash |
| **Oxide Crimson** | `--color-crimson` | `#B42318` | Semantic only: opaque public state & cryptographic forgery rejection |
| **Ochre Amber** | `--color-amber` | `#B45309` | Semantic only: open invoice due windows & paused-vault warnings |

---

## Typography, Functional Liquid Glass & Iconography

- **Display & UI (`Geist` variable `300..700`):** Swiss Neo-Grotesk with optical size-specific tracking (`-0.042em` hero display, `-0.038em` workspace H1, `-0.035em` wordmark). No literary serifs, no `Inter`.
- **Financial & Cryptographic Mono (`Geist Mono`):** `font-variant-numeric: tabular-nums` enforced on all currency figures, ledgers, CAP-84 `W…` addresses, and ciphertexts.
- **Functional Liquid Glass (Web Approximation):** Translucent glass (`backdrop-filter: blur(22px) saturate(185%)`, specular top catchlight, solid `prefers-reduced-transparency` fallback) is reserved strictly for floating chrome (detached landing nav capsule, `⌘K` palette, modal dialogs) and the active **Opal X-Ray Optical Lens**. Never apply blur to financial tables, invoice rows, or balances.
- **Single Icon Family:** [`@phosphor-icons/react`](https://phosphoricons.com/) exclusively (`regular` chrome, `bold` micro-actions, `fill` active nav & verified checkmarks).
