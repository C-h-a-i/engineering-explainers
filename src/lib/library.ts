import raw from '../data/library.json';

// One colour per unit, in order. A unit can override it with "color" in library.json.
export const UNIT_COLOURS = ['#FF5A36', '#FFD23F', '#2EDBA6', '#FF8CC6', '#7DD3FF', '#C9B1FF'];

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
export const url = (path: string) => `${base}${path.startsWith('/') ? path : `/${path}`}`;

export const clock = (seconds: number) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const spoken = (seconds: number) => {
  const s = Math.round(seconds);
  const m = Math.floor(s / 60);
  return m ? `${m} min ${s % 60} s` : `${s} s`;
};
export const total = (seconds: number) => {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
};
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface Chapter { t: number; title: string; spoken?: string; text?: string }

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Scene titles may carry _{sub} and ^{sup}; this is the HTML to show.
export const mathHtml = (s: string) =>
  escapeHtml(s).replace(/_\{(.*?)\}/g, '<sub>$1</sub>').replace(/\^\{(.*?)\}/g, '<sup>$1</sup>');
// The same title for a screen reader: the spoken heading if there is one.
export const mathSpoken = (c: Chapter) => c.spoken ?? c.title.replace(/[_^]\{(.*?)\}/g, '$1');
export interface Video {
  id: string; vt: string; number: string; slug: string; title: string; short?: string;
  duration: number; media: string; art: { width: number; height: number };
  chapters: Chapter[]; href: string; colour: string; unitNumber: number | string; unitLabel: string;
}
export interface Unit { number: number | string; title?: string; label: string; colour: string; videos: Video[]; duration: number }
export interface Course {
  slug: string; code: string; title?: string; href: string; units: Unit[]; videos: Video[]; duration: number;
  /** What the site calls the course: its title, or its code when it has no title. */
  name: string;
  college: { slug: string; name: string; href: string };
}
export interface College {
  slug: string; name: string; href: string; courses: Course[];
  /** One line under the college's name saying who it is for, e.g. which colleges. */
  for?: string;
}

// `note` is the one line under the name on the home page; leave it out of library.json to show none.
// `owner` is who made the site and the videos: credited and copyrighted in every page's footer.
export const site: {
  name: string;
  note?: string;
  owner?: { name: string; url?: string; since?: number };
} = (raw as any).site;

export const colleges: College[] = (raw as any).colleges.map((college: any) => {
  const collegeRef = { slug: college.slug, name: college.name, href: url(`/${college.slug}/`) };
  const courses: Course[] = college.courses.map((course: any) => {
    const href = url(`/${college.slug}/${course.slug}/`);
    const units: Unit[] = course.units.map((unit: any, ui: number) => {
      const colour = unit.color || UNIT_COLOURS[ui % UNIT_COLOURS.length];
      const label = `Unit ${unit.number}`;
      const videos: Video[] = unit.videos.map((v: any) => ({
        ...v,
        id: `${college.slug}/${course.slug}/${v.number}`,
        vt: `art-${college.slug}-${course.slug}-${String(v.number).replace(/\./g, '-')}`,
        media: url(v.media),
        href: `${href}${v.slug}/`,
        colour,
        unitNumber: unit.number,
        unitLabel: label,
      }));
      return { number: unit.number, title: unit.title, label, colour, videos, duration: videos.reduce((s, v) => s + v.duration, 0) };
    });
    const videos = units.flatMap((u) => u.videos);
    return { slug: course.slug, code: course.code, title: course.title, name: course.title || course.code, href, units, videos, duration: videos.reduce((s, v) => s + v.duration, 0), college: collegeRef };
  });
  return { ...collegeRef, for: college.for, courses };
});

export const courses: Course[] = colleges.flatMap((c) => c.courses);
