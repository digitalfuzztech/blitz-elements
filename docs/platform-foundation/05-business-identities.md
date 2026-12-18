# Business Identities

Identifiers normalizes trimmed ASCII identifiers to lowercase, maximum 254 bytes. Stems transliterate through iconv, remove unsafe characters and cap length. Reserved/empty/non-Latin stems use a safe deterministic fallback. Unicode email domains require an explicit ASCII representation.

Namespaces are globally unique and independent of display names. Duplicate namespaces/local parts receive numeric suffixes under database uniqueness. Email and synthetic identifiers share one case-insensitive reservation table. Retired reservations are not reassigned. Existing synthetic addresses are rejected as contact emails; allocation also avoids existing contact addresses.

The Digital Fuzz initially receives thedigitalfuzz.com; repeated isolated runs can receive numbered namespaces. Jacob Tully becomes jacobtully@namespace, the second jacobtully2@namespace, and Emma Smith emmasmith@namespace. These are login labels, not mailboxes, domain ownership proof or DNS aliases. Delivery always uses be_contacts.

be_ownership protects Main Owner through a composite membership/business/role relationship. Ordinary ownership/team mutation APIs are unavailable in Phase 1. Suspended businesses and suspended/removed memberships immediately fail context validation. Controlled provisioning creates business identity and ownership transactionally; full onboarding is deferred.
