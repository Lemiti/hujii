-- Platform administration: editable legal pages, operator details, audit log.
-- Only adds tables; no existing data is touched.

CREATE TABLE legal_documents (
    slug VARCHAR PRIMARY KEY,
    title VARCHAR NOT NULL,
    body TEXT NOT NULL,
    version INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE platform_settings (
    key VARCHAR PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    actor_email VARCHAR NOT NULL,
    action VARCHAR NOT NULL,
    target VARCHAR NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_log_created_at ON audit_log (created_at DESC);

INSERT INTO platform_settings (key, value) VALUES
    ('operator_name', 'Hujii'),
    ('contact_email', ''),
    ('contact_address', '');

-- In the texts below {{operator}}, {{contact}} and {{address}} are filled in
-- from platform_settings when a page is shown.

INSERT INTO legal_documents (slug, title, body) VALUES ('terms', 'Terms of Service', $doc$
These Terms of Service ("Terms") are an agreement between {{operator}} ("we", "us") and the company or organisation that creates a Hujii account ("you", "the Customer"). By creating an account, enrolling a computer or using the service, you accept these Terms. If you accept them for an organisation, you confirm that you have authority to bind it.

## 1. The service
Hujii is a workforce activity service for computers that the Customer owns or manages. It consists of a web console, a server and a desktop agent. Depending on what is enabled, it records the application and window title in use, active and idle time, counts of key presses and mouse clicks, and screenshots; and it can close applications that match the Customer's block rules.

## 2. Accounts
You must give accurate information, keep passwords confidential and tell us promptly about any unauthorised use. You are responsible for everything done through your accounts, including by your administrators. You must be a business or organisation; the service is not for personal or household monitoring.

## 3. Your responsibilities as the Customer
You decide which computers are monitored and why. Before enrolling a computer you must:
- own it or be authorised to manage it;
- have a lawful basis for the monitoring, and a purpose that is proportionate to it;
- tell every person who uses it, in clear language, what is collected, why, who can see it and how long it is kept;
- obtain any consent, approval or registration that the law requires, including for transferring personal data outside the country where it was collected;
- respond to requests from your employees about their personal data.

You must comply with employment, privacy and data protection law where you and your employees are, including, where it applies, the Ethiopian Personal Data Protection Proclamation No. 1321/2024.

## 4. Acceptable use
You must not, and must not allow anyone to:
- install the agent secretly, or remove or hide its setup notice or tray icon;
- enroll personal computers, or computers of people who do not work for or with you;
- use the service to discriminate, harass, or monitor activity protected by law;
- attempt to access another customer's data, probe or disrupt the service, or bypass its limits;
- copy, resell or reverse engineer the service except where the law expressly permits.

## 5. Trials, fees and payment
We may offer a free trial and may set or change its length, telling you before you are charged. Paid plans are charged as a flat monthly fee in Ethiopian birr at the price shown when you pay, through a payment provider such as Chapa or SantimPay. Fees exclude taxes you are required to pay. Fees already paid are not refunded except where the law requires. We may change prices with at least 30 days' notice; the change applies from your next billing period.

## 6. Your data
You keep all rights in the data collected from your computers. You give us permission to process it only to provide, secure and support the service and to meet legal obligations. We do not sell it or use it for advertising. Our Privacy Policy describes this processing and forms part of these Terms.

## 7. Availability and changes
We aim to keep the service available but do not guarantee uninterrupted operation. We may change or remove features. If a change materially reduces what you have paid for, you may cancel and receive a refund for the unused part of the period.

## 8. Suspension and termination
You may stop using the service at any time and may ask us to delete your account. We may suspend or close an account that breaks these Terms, creates a security or legal risk, or has unpaid fees. Where practical we will tell you first. When an account is deleted, its records and stored screenshots are erased as described in the Privacy Policy.

## 9. Intellectual property
The service, its software and its brand belong to us or our licensors. These Terms give you a limited, non-exclusive, non-transferable right to use it while your account is in good standing.

## 10. Disclaimers
The service is provided "as is" and "as available". To the extent the law allows, we exclude implied warranties, including fitness for a particular purpose. Activity measures such as active share are estimates and must not be the sole basis for decisions about a person's employment. Block rules force applications to close, and unsaved work in them is lost.

## 11. Limitation of liability
To the extent the law allows, we are not liable for indirect or consequential loss, lost profits, or lost data. Our total liability arising from the service is limited to the fees you paid us in the three months before the event giving rise to the claim. Nothing in these Terms limits liability that cannot be limited by law.

## 12. Indemnity
You will compensate us for claims, losses and costs arising from your use of the service in breach of these Terms or the law, including claims by your employees about monitoring you carried out.

## 13. Governing law and disputes
These Terms are governed by the laws of the Federal Democratic Republic of Ethiopia. The parties will first try to settle a dispute by discussion for 30 days; after that the competent courts of Ethiopia have jurisdiction.

## 14. Changes to these Terms
We may update these Terms. We will publish the new version here with its date, and give notice of material changes before they apply. Continuing to use the service after they apply means you accept them.

## 15. Contact
{{operator}}
Email: {{contact}}
{{address}}
$doc$);

INSERT INTO legal_documents (slug, title, body) VALUES ('privacy', 'Privacy Policy', $doc$
This policy explains what personal data Hujii processes, why, and what you can do about it. It is written for two groups: administrators of companies that use Hujii, and employees whose work computer has the Hujii agent.

## 1. Who is responsible
For data collected from employees' work computers, the **employer decides why and how it is collected** and is the data controller. {{operator}} processes it on the employer's instructions. For administrators' account and billing data, {{operator}} is the controller.

## 2. What is collected from a work computer
Only after someone has read the setup notice on that computer and agreed to it:
- the name of the application in front and its window title, about every 30 seconds while the computer is in use;
- screenshots of the primary screen: about every 5 minutes while in use, when a manager asks, and when a blocked application is opened;
- active and idle time, and the number of key presses and mouse clicks;
- the computer's name, operating system and the time it last contacted the server.

The agent shows a tray icon while it runs.

## 3. What is not collected
Hujii does not record which keys are pressed or what you type, and does not use the microphone, camera or location, or read the contents of your files.

**Screenshots and window titles show whatever is on screen at that moment.** That can include messages, personal or sensitive information. Avoid personal use of a monitored computer, or ask your employer what its policy is.

## 4. What we hold about administrators and companies
Company name, administrator email address, a password hash (never the password itself), employee names and optional email addresses entered by the company, block rules and settings, and subscription records. Card and wallet details are handled by the payment provider and are not stored by us.

## 5. Why it is processed
To provide the service your employer or company asked for, to keep accounts secure, to take payment, to give support and to meet legal obligations. We do not sell personal data, show advertising, or use customers' data to train machine learning models.

The employer is responsible for having a lawful basis, such as consent or another ground the law allows, and for telling employees about it.

## 6. Who can see it
- Administrators of the employing company see that company's data only.
- Platform administrators of {{operator}} can see company accounts, administrator email addresses and usage counts in the console. Access to underlying records is limited to what support, security or the law requires.
- Authorities, where we are legally required to disclose.

## 7. Service providers
We use these providers to run the service:
- Neon (database)
- Render (application server)
- Vercel (website)
- Cloudinary (screenshot storage)
- Chapa and SantimPay (payments, where used)

A screenshot stored with Cloudinary has a long, hard-to-guess web address. **Anyone who has that address can open the image**, so it should not be shared.

## 8. Where data is stored
These providers store and process data **outside Ethiopia, mainly in the United States**. Data protection law, including Ethiopia's Proclamation No. 1321/2024, may restrict such transfers or require data to be kept locally, require consent, or require approval from the regulator. The employer must check and meet these requirements before enrolling a computer. Contact us if you need to discuss where data is held.

## 9. How long it is kept
Records and screenshots are kept until they are deleted. There is currently no automatic expiry.
- Removing a person or revoking a computer stops collection immediately; history already collected remains until deletion is requested.
- Deleting a company account erases its records and its stored screenshots. Copies in providers' backups disappear as those backups expire.
- A company can ask us to delete specific data or its whole account at any time.

## 10. Security
Passwords are stored with Argon2 hashing and device credentials as hashes. Connections to the hosted service use HTTPS. Each company's data is separated, and requests are checked against the signed-in account. No system is completely secure. If a breach affects a company's data we will tell it without undue delay, so that it can meet its own notification duties, which under Ethiopian law can be as short as 72 hours.

## 11. Your rights
Depending on the law that applies, you may ask to be informed about your data, to see it, correct it, delete it, restrict or object to its processing, and receive a copy. You may also complain to the regulator, which in Ethiopia is the Ethiopian Communications Authority.

**Employees:** ask your employer first, since they control this data. If you cannot, write to us and we will forward your request and help them answer it.

## 12. Browser storage
The website keeps your sign-in session and appearance settings in your browser's local storage. It does not use advertising or analytics cookies.

## 13. Children
Hujii is for workplaces and is not intended for monitoring children.

## 14. Changes and contact
We will publish changes here with their date and give notice of material ones.

{{operator}}
Email: {{contact}}
{{address}}
$doc$);

INSERT INTO legal_documents (slug, title, body) VALUES ('eula', 'End User Licence Agreement', $doc$
This agreement covers the Hujii desktop agent (the "Software"), provided by {{operator}}. It applies to the company that installs it on its computers and to anyone who sets it up. If you do not agree, do not install or start the Software.

## 1. Licence
{{operator}} grants the Customer a non-exclusive, non-transferable, revocable licence to install and run the Software on computers it owns or manages, for use with its Hujii account and subject to the Terms of Service.

## 2. What the Software does
Once set up with a one-time code and the notice has been accepted, the Software:
- records the application and window title in use, active and idle time, and counts of key presses and clicks;
- takes screenshots of the primary screen;
- **force-closes applications that match the company's block rules, losing any unsaved work in them**;
- sends this information to the company's Hujii account, holding some of it on the computer while offline.

## 3. Notice and transparency
The Software shows what it collects before it starts and keeps a tray icon while running. You must not remove, disable or disguise these, or install it on anyone's computer without their knowledge.

## 4. Restrictions
You must not copy the Software except to install it as licensed; sell, rent or sublicense it; reverse engineer or modify it except where the law expressly permits; or use it on personal computers or for any unlawful monitoring.

## 5. Security software and compatibility
Because it captures the screen, counts input and closes programs, security products may warn about the Software. Do not weaken your security settings for other programs to run it. It is built and tested for Windows.

## 6. Updates
We may release updates and may stop supporting older versions. Updates are installed by running a newer installer.

## 7. Ending the licence
The licence ends when the company's account ends or this agreement is broken. You may uninstall the Software at any time through your computer's settings. A company can also revoke a computer from its console, which stops collection.

## 8. No warranty
The Software is provided "as is", without warranties of any kind to the extent the law allows. It may not record everything and must not be relied on for safety or as the sole evidence about a person's conduct.

## 9. Liability
To the extent the law allows, liability for the Software is limited as set out in the Terms of Service. Nothing here limits liability that cannot be limited by law.

## 10. Governing law
The laws of the Federal Democratic Republic of Ethiopia apply.

## 11. Contact
{{operator}}
Email: {{contact}}
{{address}}
$doc$);
