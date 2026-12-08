import { Suspense } from 'react';
import { data, managerList } from '@/lib/data';
import StoryBrowser from '@/components/StoryBrowser';

export const metadata = { title: 'Storylines' };

export default function Storylines() {
  const stories = data.stories.map(({ weight, pids, ...s }) => s);
  const seasons = data.seasons.map((s) => s.season).reverse();
  return (
    <>
      <div className="page-head">
        <h1>Storylines</h1>
        <p className="lede">
          Found by combing every box score: career games that sank a team, stars left on the bench in close losses,
          players torching the team that traded them, and seasons decided by the schedule.
        </p>
      </div>
      <Suspense fallback={<div className="empty">Loading…</div>}>
        <StoryBrowser stories={stories} managers={managerList.map((m) => ({ uid: m.uid, name: m.name }))} seasons={seasons} />
      </Suspense>
    </>
  );
}
