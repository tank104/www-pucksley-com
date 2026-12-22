// /img/<content hash>-<width>.webp: the small copies smallImage() points at.
import type { APIRoute } from 'astro';
import { allSmallImages, smallWebp } from '../../lib/small-image';

export const getStaticPaths = () => allSmallImages().map(({ name, file, width }) => ({ params: { name }, props: { file, width } }));

export const GET: APIRoute = async ({ props }) =>
  new Response(await smallWebp(props.file, props.width), { headers: { 'Content-Type': 'image/webp' } });
