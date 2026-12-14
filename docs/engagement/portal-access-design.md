# Marin VIP authentication implementation boundary

Owner directive: initial login and admin effort absorbed within existing cap. No extra recurring expenses authorized.

Netlify Identity supports invite/password and admin operations but app-user MFA support not established. Preferred candidate is dedicated Supabase Auth (documented TOTP/AAL2). Do not reuse personal/Bicameral databases. Dedicated organization/project and cost confirmation, approved sender/SMTP and bootstrap admin identity required. Default Supabase email cannot deliver to non-team recipients. References: https://supabase.com/docs/guides/auth/auth-mfa ; https://supabase.com/docs/guides/auth/auth-smtp ; https://supabase.com/docs/guides/auth/users .

Login: invitation → single-use link → choose password → sign in → workspace. Recovery and expired link handled clearly. Admin: same login → MFA → user list, invite, suspend client, recovery. Admin provisioning and role changes out of band. No public signup. No hosted customer figures.

Server adapter must verify provider signature, expiry, live session and current membership before passing a trusted identity to the policy module; never trust user metadata. Protect every tool and admin URL at edge, verify every API request, HTTP-only secure cookies, CSRF/origin checks, rate limits, redacted audit metadata, last-admin protection. Test anonymous, expired, revoked, wrong role, replay, direct URLs and all prior immutable aliases; address public demo/source exposure before external release. Preserve Netlify SSO until replacement verified. No auth data or secrets in public assets.

The policy module is a tested foundation, not yet connected to the provider or routed. Login UI, provider adapter, invitations, recovery, live admin panel and actual edge enforcement remain outstanding. No accounts created or protection removed.
