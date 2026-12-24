import Link from "next/link";
import { BASE_PATH } from "../site.ts";
import { LatestPosts } from "../components/latest-posts.tsx";

export default function NotFound() {
  return (
    <>
      <div className="hero not-found">
        <p className="not-found-code" aria-hidden="true">
          404
        </p>
        <div>
          <h1>這一頁不見了</h1>
          <p>可能是網址打錯，或文章已經搬家、刪除。搜尋看看，或從下面的最新文章繼續逛。</p>
          <form role="search" aria-label="搜尋全站" method="get" action={`${BASE_PATH}/search/`} className="not-found-search">
            <input type="search" name="q" placeholder="搜尋文章" aria-label="搜尋文章" />
            <button type="submit" className="button">
              搜尋
            </button>
          </form>
          <p>
            <Link href="/">回到首頁</Link>
          </p>
        </div>
      </div>
      <LatestPosts />
    </>
  );
}
