-- Issue 96. The Social links and Resume download sections are gone: the
-- profile's links and its Resume button cover both. Every stored draft drops
-- the two section types, their sample markers and the links' retired
-- `showInSocialComponent` flag. A link the Social links section showed but the
-- profile hid now shows in the profile, so no published link disappears. A
-- Resume section's PDF moves to `profile.resume`. Each step only removes or
-- moves content, so no draft grows past the 1 MiB check.
--
-- Bounded saves address entries by index, so every changed draft gets a new
-- revision: an open editor or staged attempt then hits a revision conflict
-- instead of patching shifted indexes.
--
-- SQLite drops the JSON subtype of a subquery result, so each one is wrapped
-- in json() to be stored as JSON rather than as a string. json_each reports
-- true as 1, so sample markers are rebuilt from their JSON type.
UPDATE portfolio SET
  draft = json_set(draft, '$.profile.resume', json((
    SELECT json_extract(c.value, '$.data.file') FROM json_each(portfolio.draft, '$.components') c
    WHERE json_extract(c.value, '$.type') = 'resume' AND json_type(c.value, '$.data.file') = 'object'
    LIMIT 1
  )))
WHERE json_type(draft, '$.profile') = 'object'
  AND json_type(draft, '$.profile.resume') IS NULL
  AND EXISTS (
    SELECT 1 FROM json_each(portfolio.draft, '$.components') c
    WHERE json_extract(c.value, '$.type') = 'resume' AND json_type(c.value, '$.data.file') = 'object'
  );
--> statement-breakpoint
UPDATE portfolio SET
  draft = json_replace(
    draft,
    '$.links', json((
      SELECT json_group_array(json_remove(
        json_set(l.value, '$.showInProfile', json(CASE
          WHEN json_extract(l.value, '$.showInProfile') THEN 'true'
          WHEN json_extract(l.value, '$.showInSocialComponent') AND EXISTS (
            SELECT 1 FROM json_each(portfolio.draft, '$.components') c
            WHERE json_extract(c.value, '$.type') = 'social-links'
          ) THEN 'true'
          ELSE 'false'
        END)),
        '$.showInSocialComponent'
      ) ORDER BY l.key)
      FROM json_each(portfolio.draft, '$.links') l
    )),
    '$.samples', json((
      SELECT json_group_object(s.key, CASE s.type
        WHEN 'true' THEN json('true') WHEN 'false' THEN json('false') WHEN 'null' THEN json('null')
        WHEN 'text' THEN json_quote(s.value) ELSE json(s.value)
      END)
      FROM json_each(portfolio.draft, '$.samples') s
      WHERE s.key NOT IN (
        SELECT 'components.' || json_extract(c.value, '$.id') FROM json_each(portfolio.draft, '$.components') c
        WHERE json_extract(c.value, '$.type') IN ('social-links', 'resume')
      )
    )),
    '$.components', json((
      SELECT json_group_array(json(c.value) ORDER BY c.key)
      FROM json_each(portfolio.draft, '$.components') c
      WHERE json_extract(c.value, '$.type') NOT IN ('social-links', 'resume')
    ))
  ),
  draft_rev = draft_rev + 1,
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE EXISTS (
    SELECT 1 FROM json_each(portfolio.draft, '$.components') c
    WHERE json_extract(c.value, '$.type') IN ('social-links', 'resume')
  )
  OR EXISTS (
    SELECT 1 FROM json_each(portfolio.draft, '$.links') l
    WHERE json_type(l.value, '$.showInSocialComponent') IS NOT NULL
  );
