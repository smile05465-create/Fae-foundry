# Security Rules (non-negotiable)

1. Never store passwords. Never send passwords to any AI provider.
2. No API keys in frontend code. Keys live only in Cloudflare/GitHub secrets. CI test fails if a key pattern appears in app files.
3. Never commit secrets. This repo is **public**.
4. Never bypass authentication or verification.
5. No unrestricted AccessibilityService, no screen reading, no device automation.
6. No sensitive account actions without the owner's authorization.
7. No deploy of security-sensitive changes without review.
8. Free-tier AI providers may train on prompts: never send personal data to them.
9. Owner approval required for: spending money, publishing/deploying, deleting important data, irreversible changes, security boundary changes, changes to FAE's identity.
10. Provider age rules are respected. Where 18+ is required, a parent or guardian owns the account.
