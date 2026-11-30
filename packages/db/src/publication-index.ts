import type { Candidate } from "./publication-tasks";

// A work entry shows its upload, else its fetched favicon while that favicon
// still belongs to the organization link. Only the shown asset is checked and
// published, so a leftover favicon never blocks Publish or reaches the public
// bucket.
export const workLogoShown = (entry: string) =>
  `json_extract(${entry},'$.logo.assetId') IS NULL AND json_extract(${entry},'$.favicon.assetId') IS NOT NULL AND json_extract(${entry},'$.favicon.sourceUrl')=json_extract(${entry},'$.organizationUrl')`;

// Index only typed reference/page collections. Dense text bodies never enter a
// json_tree scan. This is one row per candidate, not one row per component.
export async function preparePublicationIndex(db: D1Database, row: Candidate) {
  await db
    .prepare(`WITH p AS MATERIALIZED (SELECT id,source FROM publication_candidate WHERE id=? AND lease_token=? AND lease_until>? AND status='preparing'),
    c AS MATERIALIZED (SELECT j.key AS idx,j.value,json_extract(j.value,'$.type') AS kind FROM p,json_each(p.source,'$.components') j WHERE json_extract(j.value,'$.type')='projects'),
    projects AS MATERIALIZED (SELECT c.idx,e.key AS entry,e.value FROM c,json_each(c.value,'$.data.entries') e WHERE c.kind='projects'),
    works AS MATERIALIZED (SELECT e.value FROM p,json_each(p.source,'$.components') j,json_each(j.value,'$.data.entries') e WHERE json_extract(j.value,'$.type')='work-experience'),
    cases AS MATERIALIZED (SELECT '$.components['||idx||'].data.entries['||entry||']' AS path,json_extract(value,'$.caseStudy.slug') AS slug,json_extract(value,'$.id') AS id FROM projects WHERE json_type(value,'$.caseStudy')='object' ORDER BY idx,entry),
    refs AS (SELECT * FROM (
      SELECT json_extract(source,'$.profile.avatar.assetId') AS id,'avatar' AS purpose FROM p
      UNION ALL SELECT json_extract(source,'$.profile.banner.assetId'),'banner' FROM p
      UNION ALL SELECT json_extract(source,'$.profile.faceReveal.image.assetId'),'face' FROM p
      UNION ALL SELECT json_extract(source,'$.profile.resume.assetId'),'resume' FROM p
      UNION ALL SELECT json_extract(source,'$.seo.ogImage.assetId'),'og' FROM p
      ) UNION ALL SELECT * FROM (SELECT json_extract(value,'$.image.assetId'),'project' FROM projects
      UNION ALL SELECT json_extract(n.value,'$.attrs.assetId'),'case_study' FROM projects,json_each(projects.value,'$.caseStudy.body.content') n WHERE json_extract(n.value,'$.type')='image'
      UNION ALL SELECT json_extract(value,'$.logo.assetId'),'logo' FROM works
      UNION ALL SELECT json_extract(value,'$.favicon.assetId'),'logo' FROM works WHERE ${workLogoShown("value")}
    )) INSERT INTO publication_candidate_index(candidate_id,value)
    SELECT p.id,json_object(
      'assets',json((SELECT json_group_array(json_object('id',id,'purpose',purpose)) FROM (SELECT DISTINCT id,purpose FROM refs WHERE id IS NOT NULL ORDER BY id,purpose))),
      'cases',json((SELECT json_group_array(json_object('path',path,'slug',slug,'id',id)) FROM cases)),
      'resume',json((SELECT json_object('path','$.profile.resume','ordinal',(SELECT count(*)+1 FROM cases)) FROM p WHERE json_type(source,'$.profile.resume')='object')))
    FROM p WHERE true ON CONFLICT DO NOTHING`)
    .bind(row.id, row.lease_token, Date.now())
    .run();
}

/**
 * Whether a candidate of `portfolio` still needs `asset`, as one SQL
 * expression over two column or parameter expressions. A sealed source
 * retains its references before and after indexing, so before indexing it
 * retains every asset of the portfolio; a version reference keeps the indexed
 * references after the source is released. The Phase 51 upload collector
 * applies this together with draft and staging references.
 */
export const publicationRetains = (
  portfolio: string,
  asset: string,
) => `EXISTS(SELECT 1 FROM publication_candidate c
    WHERE c.portfolio_id=${portfolio} AND (c.source IS NOT NULL OR EXISTS(SELECT 1 FROM publish_version v WHERE v.candidate_id=c.id)) AND (
      NOT EXISTS(SELECT 1 FROM publication_candidate_index x WHERE x.candidate_id=c.id)
      OR EXISTS(SELECT 1 FROM publication_candidate_index x,json_each(x.value,'$.assets') r
        WHERE x.candidate_id=c.id AND json_extract(r.value,'$.id')=${asset})))`;

export async function publicationRetainsAsset(
  db: D1Database,
  portfolioId: string,
  assetId: string,
) {
  const row = await db
    .prepare(`SELECT ${publicationRetains("?", "?")} AS retained`)
    .bind(portfolioId, assetId)
    .first<{ retained: number }>();
  return row?.retained === 1;
}
