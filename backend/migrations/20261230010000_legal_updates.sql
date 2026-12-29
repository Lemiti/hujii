-- The desktop agent can now offer updates from inside the app.
UPDATE legal_documents
SET body = replace(body,
        'Updates are installed by running a newer installer.',
        'Updates are installed by running a newer installer or, in versions that offer it, from inside the Software when you choose to.'),
    version = version + 1,
    updated_at = NOW()
WHERE slug = 'eula';

UPDATE legal_documents
SET body = replace(body,
        '- the computer''s name, operating system and the time it last contacted the server.',
        '- the computer''s name, operating system, agent version and the time it last contacted the server.'),
    version = version + 1,
    updated_at = NOW()
WHERE slug = 'privacy';
