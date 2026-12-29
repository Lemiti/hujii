-- Plans: screenshot retention counts from when the server received the image
-- (an employee computer's clock may be wrong), and public-page visit counts.

ALTER TABLE screenshots ADD COLUMN uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
-- Existing screenshots age from when they were taken, so the new limits apply to them too.
UPDATE screenshots SET uploaded_at = LEAST(taken_at, NOW());
CREATE INDEX idx_screenshots_uploaded_at ON screenshots (uploaded_at);

CREATE TABLE page_views (
    day DATE NOT NULL,
    page VARCHAR NOT NULL,
    views BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (day, page)
);

UPDATE legal_documents
SET body = replace(replace(body,
        'Records and screenshots are kept until they are deleted. There is currently no automatic expiry.',
        'Screenshots are deleted automatically and permanently according to the company''s plan:

- Free: after 5 hours; screenshots taken because of a block rule after 24 hours;
- Starter: after 7 days;
- Business: after 30 days;
- Enterprise: after 90 days.

When a paid plan lapses, the Free periods apply after a short grace period. Other records (activity, window titles and counts) are kept until they are deleted.'),
        'It does not use advertising or analytics cookies.',
        'It does not use advertising or analytics cookies. We count visits to our public pages by page and day only, without cookies, addresses or identifiers.'),
    version = version + 1,
    updated_at = NOW()
WHERE slug = 'privacy';

UPDATE legal_documents
SET body = replace(body,
        'We may offer a free trial and may set or change its length, telling you before you are charged.',
        'Every new account starts on the Free plan, which limits the number of computers and features and keeps screenshots only briefly. We may change the limits of the Free plan, telling you in advance. Screenshots past their plan''s retention period are deleted permanently and cannot be recovered.'),
    version = version + 1,
    updated_at = NOW()
WHERE slug = 'terms';
