# M8.9R Original Catalogue Reconciliation

## Source and verified recovery

The 16 event names are identical in `backend/prisma/seeds/event-categories.sql` introduced at `341661a`, and in the protected Original and Review archives. The separate `vendor-categories.sql` introduced at `38bd5a6` contains the same labels for 16 Vendor eligibility roots. Those two catalogues have separate identifiers and relationship tables. Audit verified both archive SHA-256 checksums without restoring either database. [Original seed](../backend/prisma/seeds/event-categories.sql) · [Vendor seed](../backend/prisma/seeds/vendor-categories.sql) · [Backup evidence](database-backup-recovery-runbook.md)

| No. | Canonical Event Category | No. | Canonical Event Category |
| --- | --- | --- | --- |
| 1 | อาหาร | 9 | เทคโนโลยี |
| 2 | เครื่องดื่ม | 10 | หนังสือและเครื่องเขียน |
| 3 | แฟชั่น | 11 | เด็กและครอบครัว |
| 4 | ความงาม | 12 | กีฬา |
| 5 | สุขภาพ | 13 | ต้นไม้ |
| 6 | ศิลปะและงานคราฟต์ | 14 | บริการ |
| 7 | บ้านและไลฟ์สไตล์ | 15 | ของสะสม |
| 8 | สัตว์เลี้ยง | 16 | ดนตรี |

The original development seed has 12 stable slugs. Its data array moved verbatim into a side-effect-free module so the isolated adapter can reuse it. The legacy scripts retain their existing development guards and relative-date behavior. The recovery adapter uses the archival timestamp snapshot, because those absolute data values are available, and keeps the existing Prisma schema and all eight migrations. Historical numeric identifiers establish provenance. The target assigns its own IDs. [Original event declarations](../backend/prisma/seeds/original-event-data.js) · [Archive manifest](../backend/prisma/seeds/original-catalog-archive.json)

| Original source IDs | Recovered data | Treatment in isolation |
| --- | --- | --- |
| 1 through 12 | Craft & Coffee Fest, Bangkok Art Market, Paws & Friends Expo, Chiang Mai Vinyl Fair, Siam Street Food Festival, Bangkok Book Weekend, Vintage Fashion Market, Green Living Festival, Sunset Music Festival, Beauty & Wellness Expo, Future Tech Thailand and Family Fun Day | Original slugs, text, venue, province, status, Bangkok schedule, capacity and all 19 category mappings. 8 PUBLISHED, 2 VENDOR_OPEN, 1 COMPLETED, 1 DRAFT. |
| 1 and 3 | Craft & Coffee Fest Early Coffee Art at 100 THB with capacity 30. Paws & Friends Expo Free Admission with capacity 500. | Original ticket types, restrictions, sale times and max per order. Craft historical sales end on 11 December at 06:59:59 ICT. |
| 1 | Craft & Coffee Fest booth A01 in zone A with WEST Hall Wall at 2500 THB. B01 in zone B with EAST Hall Wall at 2000 THB. | Original booth codes, zone and type metadata. Historical holds reference excluded transactions. Newly bound inventory defaults to UNAVAILABLE. The isolated eligibility test explicitly opens the fresh demo inventory and proves each booth has no historical hold. Archived 100×100 dimensions describe test inventory and need Owner review before public use. |
| 1 | Craft & Coffee Fest allowed Vendor category ศิลปะและงานคราฟต์. | The exact original relationship is imported. Other events retain their documented absence of allowed Vendor category or inventory. |
| Organizer of the 12 seed rows | Bangkok Creative Space. | Adapter requires a distinct active synthetic Organizer that the operator supplies on the isolated target. The hosted identity is a decision for the coordinated import. Personal accounts and private contact or payout fields are excluded. |

## Excluded and pending Owner review

- The 12 seed cover URLs are title-based `placehold.co` placeholders. Both archives have zero `event_images` rows. The adapter uses the site's existing missing-image fallback. Original event photography and usage approval are still needed for actual covers. The active RC1.1 Presentation art has different provenance and stays associated with its source records.
- Both archives contain four additional non-seed event rows and seven additional ticket types. Their status distribution is two PUBLISHED, one COMPLETED and one VENDOR_OPEN. They require provenance and suitability review before import. The seed ticket script is empty, so prices for those additional rows are outside the initial manifest.
- Both archives contain six vendor profiles and two products from one profile. The seed did not create these stores and the archives connect them to historical accounts. Developer B's tracked `vendorMock.js` has two fictional store layouts and three mock products. Confirm the suitable source store and product rows and their explicit synthetic profile mapping before adopting them. Existing store API, product interfaces and profile ownership stay in use. Historical applications are never manufactured to publish a store as participating.
- Keep true archived dates by default. For a presentation after the original sale and booking cut-offs, propose exact new dates for the two windows and mark them as demonstration adjustments. Technical and RC1.1 Presentation inventory are available separately for a coordinated payment demonstration.
- Personal accounts, credentials, contacts, sessions, transactions, notifications, applications, held inventory, payments, provider events, capture allocations, refunds and payouts are excluded from restoration.

## Reconciliation on the approved Demo

Deploy checkpoint `3e4f90fe566c4a6c79df0f5a209db131d3292607` remained live as `dep-dcb7hu67bikc73cpb3n0`. A read-only E06-bound snapshot at 17:22 ICT on 7 December found 40 users, including 31 Presentation, four technical, three Owner and two approved mail-test accounts. It found 22 events, 104 booths, 44 ticket types, eight orders, seven tickets, three Vendor applications, six payments, nine provider events, five captures, three refunds, one payout and 24 notifications. The category directory currently contains six `นำเสนอ · …` rows, mapped to all 16 Presentation events. Vendor eligibility contains those six synthetic roots and `สินค้าสาธิต`.

1. Supply the exact synthetic Organizer mapping and review excluded catalog rows and booth availability. Verify the approved E06 target, original SHA-256 evidence, slug/owner collisions, eight migrations, remaining windows and backup preservation before a hosted approval.
2. Insert or reuse the 16 Event Category rows by their unique canonical names and the 16 separate active original Vendor roots by their exact root names. Apply the original event and inventory manifest transactionally without changing the category identities or mappings of existing records. The local adapter has an explicit local-cluster guard. A future hosted executor must bind to the agreed E06 project, branch, database, direct TLS connection, owner, Render identity and catalogue manifest, and requires separate coordinated approval.
3. Once all 16 original Event Category rows exist, RC1.2's existing category directory endpoint supplies those exact data-backed IDs and names to Homepage/Listing and Vendor Search. A database currently holding only legacy categories retains its directory until the canonical set is complete. Direct legacy category filter URLs retain the previous mapping behavior. Legacy event category tags still describe their assigned records in event details. Owner review is required to hide or relabel those legacy tags, or map them to verified equivalent **original** categories. Event/Vendor names are never automatically merged.
4. Technical, Owner and Presentation records remain independently identifiable by namespace and their existing ownership. Public browse visibility still follows status; it has no fixture-namespace hiding rule. Hiding technical or prior Presentation events from general browse would need an approved explicit publication policy that preserves existing details, orders and eligibility. Keep current event statuses and ledger history during source rollback.

## Why the Owner Vendor saw two events

At the read-only checkpoint the Owner Vendor was active with one active Vendor category, `สินค้าสาธิต`. The existing service returned two items on page 1 of 1 (size 12). The results were not shortened by pagination or timezone conversion. The current listing uses UTC instants and Bangkok date boundaries for date-only controls. No existing application for this Vendor affected the result.

| Result | Sanitized event identifiers and reason |
| --- | --- |
| Included | `eventhub-hosted-sandbox-market` and `eventhub-owner-acceptance-market` had open windows, matching active category and two eligible paid booths each. |
| No eligible category | `eventhub-hosted-sandbox-cancel` lacked an allowed category and bookable booth. The 13 open Presentation events had inventory under their own synthetic roots: `acoustic-garden`, `campus-book-fair`, `campus-tastes`, `ceramics-fair`, `courtyard-market`, `garden-movement`, `maker-weekend`, `printmaking-lab`, `reading-club`, `robotics-expo`, `science-open-day`, `student-stage` and `wellness-fair`. |
| Not open | Presentation `campus-walk`, `community-print` and `design-exhibit`; technical `eventhub-rc1-tech-cancellation`, `eventhub-rc1-tech-expiry` and `eventhub-rc1-tech-settlement` did not satisfy status or time windows. |

The isolated test proves a Vendor without matching categories cannot access original Craft & Coffee eligibility, and a separate synthetic Vendor with the archived craft category can qualify within its archived window. The live Owner category is preserved. Use a separate authorized matching account, or an explicitly approved shop category change through the existing profile API, rather than weakening server eligibility.

## Isolated verification

`bash backend/integration/run-local-m2.sh m89r-catalog` passed two PostgreSQL tests against the current eight migrations and zero Prisma drift. Tests cover real 16-category API output, 19 source mappings, legacy data and direct filters, 12 stable event IDs on replay, collision refusal, target identity, ticket and booth prices, and live eligibility predicates under explicit historical timestamps. No hosted catalog or visibility changes were made. [Adapter](../backend/integration/original-catalog.js) · [Target tests](../backend/integration/original-catalog.integration.js)
