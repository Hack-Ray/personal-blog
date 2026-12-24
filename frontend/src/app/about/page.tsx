import type { Metadata } from "next";
import { authorImageOf, thumbnailOf } from "../../content/card.ts";
import { loadSiteContent } from "../../content/load.ts";
import { renderMarkdown } from "../../content/markdown.ts";
import { profilePage } from "../../content/structured-data.ts";
import { JsonLd } from "../../components/json-ld.tsx";
import { absoluteUrl, BASE_PATH } from "../../site.ts";
import { ArticleBody } from "../../components/article-body.tsx";
import { LinkIcon } from "../../components/link-icon.tsx";
import { PostDate } from "../../components/post-date.tsx";

export function generateMetadata(): Metadata {
  return {
    title: "關於",
    description: loadSiteContent().profile.headline || undefined,
    alternates: { canonical: absoluteUrl("/about/") },
  };
}

export default function AboutPage() {
  const { profile } = loadSiteContent();
  const { name, headline, location, intro, now, links, experience, projects } = profile;
  // Profile entries may repeat, and these lists never reorder, so positions are the keys.
  return (
    <>
      <JsonLd data={profilePage({ name, links })} />
      <section className="profile-card">
        <img src={`${BASE_PATH}/${authorImageOf(profile)}`} alt="" width="96" height="96" />
        <div>
          <h1>{name}</h1>
          {headline && <p>{headline}</p>}
          {location && <p className="meta">{`所在地：${location}`}</p>}
          {links.length > 0 && (
            <ul className="links">
              {links.map((l, i) => {
                const email = l.url.startsWith("mailto:");
                return (
                  <li key={i}>
                    <a href={l.url} className={email ? "button button-primary" : "button"} rel="me noopener" target={email ? undefined : "_blank"}>
                      <LinkIcon url={l.url} />
                      {l.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      {intro && <ArticleBody html={renderMarkdown(intro, BASE_PATH)} />}
      {now && (
        <section id="now">
          <h2>最近在做的事</h2>
          <p className="meta">
            更新於 <PostDate date={now.updatedAt} />
          </p>
          <ArticleBody html={renderMarkdown(now.text, BASE_PATH)} />
        </section>
      )}
      {experience.length > 0 && (
        <section>
          <h2>經歷</h2>
          <ul className="experience-list">
            {experience.map((e, i) => (
              <li key={i}>
                <div className="experience-head">
                  <span>
                    <strong>{e.role}</strong> · {e.organization}
                  </span>
                  <span className="meta">{e.period}</span>
                </div>
                {e.description && <p>{e.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {projects.length > 0 && (
        <section>
          <h2>作品</h2>
          <ul className="project-grid">
            {projects.map((p, i) => (
              <li key={i} className="project-card">
                {p.cover && <img className="project-cover" src={`${BASE_PATH}/${thumbnailOf(p.cover)}`} alt="" loading="lazy" />}
                <div>
                  <h3>
                    {p.url ? (
                      <a href={p.url} target="_blank" rel="noopener">
                        {p.name}
                      </a>
                    ) : (
                      p.name
                    )}
                  </h3>
                  <p>{p.description}</p>
                  {p.outcome && (
                    <p>
                      <strong>挑戰與成果：</strong>
                      {p.outcome}
                    </p>
                  )}
                  {(p.demo || p.source) && (
                    <p className="project-links">
                      {p.demo && (
                        <a href={p.demo} target="_blank" rel="noopener" aria-label={`${p.name} 的 Demo`}>
                          Demo
                        </a>
                      )}
                      {p.source && (
                        <a href={p.source} target="_blank" rel="noopener" aria-label={`${p.name} 的原始碼`}>
                          原始碼
                        </a>
                      )}
                    </p>
                  )}
                  {p.tags.length > 0 && <ProjectTags tags={p.tags} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const VISIBLE_TAGS = 8;

/** Long tag lists fold behind a "+N" toggle; <details> keeps it working without JavaScript. */
function ProjectTags({ tags }: { tags: string[] }) {
  const visible = tags.slice(0, VISIBLE_TAGS);
  const hidden = tags.slice(VISIBLE_TAGS);
  const chips = (list: string[]) => list.map((t, i) => <span key={i} className="tag-chip">{t}</span>);
  if (hidden.length === 0) return <div className="project-tags">{chips(visible)}</div>;
  return (
    <details className="project-tags-more">
      <summary className="project-tags">
        {chips(visible)}
        <span className="tag-chip tag-more">
          <span className="tags-show">
            <span aria-hidden="true">+{hidden.length}</span>
            <span className="visually-hidden">{`再顯示 ${hidden.length} 個標籤`}</span>
          </span>
          <span className="tags-hide">收合</span>
        </span>
      </summary>
      <div className="project-tags">{chips(hidden)}</div>
    </details>
  );
}
