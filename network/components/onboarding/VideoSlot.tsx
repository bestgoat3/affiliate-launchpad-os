import { mediaAsset } from '@/lib/welcome';
import VideoPlayer from './VideoPlayer';
import type { Scene } from './scenes';

/**
 * Server wrapper: looks for public/media/{id}.mp4 (+ .vtt captions, .jpg poster) at request time, so dropping the
 * produced video into the folder is all it takes. Falls back to the storyboard until then.
 */
export default function VideoSlot({ id, title, scenes, initialPct, onProgress }: {
  id: string; title: string; scenes: Scene[]; initialPct?: number;
  onProgress?: (id: string, pct: number) => Promise<unknown>;
}) {
  const a = mediaAsset(id);
  return <VideoPlayer id={id} title={title} mp4={a.mp4} vtt={a.vtt} poster={a.poster} scenes={scenes} initialPct={initialPct} onProgress={onProgress} />;
}
