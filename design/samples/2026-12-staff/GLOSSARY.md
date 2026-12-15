# Staff language

A case records a request for help. A lead records an inquiry about buying or trying Aivo. If a customer needs both, keep two linked records. Staff need to know which action reaches the customer before selecting it.

[The proposed catalogue](glossary.json) contains 20 labels in each of the ten supported locales. Each locale object is the proposed content of `staffGlossary` in the corresponding platform admin message file. This review leaves production catalogues unchanged. After approval, translate full sentences and plural forms in the host app. Pass translated labels to shared parts as props. Keep existing wire names, access rules and stored events.

## Records and people

| Label | Use it for | Example in context |
| --- | --- | --- |
| Staff | The people who work in Aivo’s console. For an individual, use the role or “staff member”. | Assign to a staff member |
| Organization | A customer account held by an institution when its precise type is unknown or the list spans several types. | Find an organization |
| District | The school authority responsible for one or more schools. | District administrator |
| School | A specific school. Use its verified name where the viewer has access. | Select a school |
| Family | The household using a family account. Use the person’s actual role for an individual. | Family plan |
| Lead | An inquiry that Sales can follow up. | Log a call on this lead |
| Deal | The sales work associated with a possible purchase. | Open deal |
| Quote | A versioned offer with a price, terms and expiry. | Review quote |
| Order | A request to fulfill agreed terms. Approval and fulfillment are separate events. | Order awaiting approval |
| Contract | The agreement governing the sale. Use “signed” only with signature evidence. | View contract |
| Case | A support request with a case number and a history. Use the same noun in exports, hand-offs and search. | Find a case by number |
| Pilot | The product a customer tries for a limited period. A sales stage alone cannot establish that a pilot exists. | Pilot ends on 18 January |

Use “customer” when speaking about the recipient of a message. For the account itself, use the most specific verified type. Keep “operator”, “workforce”, “tenant” and “ticket” out of staff-facing labels. Resolve the account type and authorized display name before presenting it.

## Actions and states

| Label | Meaning and boundary |
| --- | --- |
| Code request | Marketing asks Finance to issue a code. A request does not create a usable code. |
| Internal note | Visible only to authorized staff. Keep it separate from the reply editor and label it on every timeline entry. |
| Reply to customer | A message intended for the customer. Show the recipient and channel before sending. Display “Queued” only on queue acceptance. Use “Delivered” only when delivery is confirmed. |
| Activity log | A history of actions. Name its actual coverage, filters, time zone and missing sources. Never imply full coverage while only the administration log is available. |
| Support view | A limited account view tied to a case. Show consent when required, expiry and how the customer can end access. |
| Read only | The person can inspect permitted content. Explain which role may make changes. |
| Access denied | The role cannot open the page. Name the page and who can grant access. Omit protected details and preserve the route. |
| Mark as issued | Change a quote’s status. Sending it is a separate action that needs a delivery record. |

## Localized examples

Keep the audience visible in both the action and the saved entry. The following strings are standalone labels. Ask a fluent reviewer to check them in context before release.

| Locale | Staff only | Customer-facing action | Limited access |
| --- | --- | --- | --- |
| en | Internal note | Reply to customer | Read only |
| es | Nota interna | Responder al cliente | Solo lectura |
| fr | Note interne | Répondre au client | Lecture seule |
| de | Interne Notiz | Kunden antworten | Schreibgeschützt |
| pt | Nota interna | Responder ao cliente | Somente leitura |
| ar | ملاحظة داخلية | الرد على العميل | للقراءة فقط |
| hi | आंतरिक टिप्पणी | ग्राहक को जवाब दें | केवल पढ़ने के लिए |
| ja | 社内メモ | 顧客に返信 | 閲覧のみ |
| ko | 내부 메모 | 고객에게 답장 | 읽기 전용 |
| zh | 内部备注 | 回复客户 | 只读 |

## Language for failures and uncertain outcomes

- **Service names.** Name the task or data the person recognizes. Replace a message such as `admin-svc unavailable` with “We couldn’t load the case history. Try again.” If other sections loaded, leave those sections visible and put the retry control beside the failed section.
- **Reason codes.** Map each known code to a translated explanation and a safe next action. For an unknown result after a write, use “We couldn’t confirm the change. Check the activity log before trying again.” Offer that link only if the role can open the relevant log. Never invite a blind retry of a payment or pilot creation. Keep approved diagnostic codes behind a restricted details control and exclude sensitive values.
- **Enums.** Map values explicitly to catalogue keys. For example, render `pending_approval` as “Awaiting approval”. Never derive a label by replacing underscores. Use “Status unavailable” for an unknown value and leave the action unavailable until the server confirms eligibility.
- **Dates and amounts.** Display local dates and times with the zone, including in timelines. Show each currency separately. In Arabic, isolate codes, references and mixed-direction names using bidirectional markup. Use locale-aware full messages for a count such as “3 open cases”.
- **Labels and evidence.** A failed read cannot establish zero. A page of 50 cases cannot establish the full backlog. If the pilot exists but delivery is uncertain, identify both outcomes separately. If the pilot itself is uncertain, direct staff to check the pilots list before they retry.
