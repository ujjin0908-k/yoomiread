import { usePictureUrl } from '../picture';
import type { BookVolume } from '../types';

/**
 * The title page of a volume, above the first chapter of a volume in a book that holds them all in one file: the
 * volume's cover, its number, name and opening line.
 */
export function VolumeStart({ volume }: { volume: BookVolume }) {
  const cover = usePictureUrl(volume.picture, `volume:${volume.label}:${volume.from}`);
  return (
    <section className="volume-start" aria-label={`${volume.label}: ${volume.title}`}>
      {cover && (
        <figure className="volume-cover">
          <img src={cover} alt={`Cover of ${volume.label}: ${volume.title}`} />
          {volume.credit && <figcaption>{volume.credit}</figcaption>}
        </figure>
      )}
      <p className="volume-label">{volume.label}</p>
      <h2 className="volume-title">{volume.title}</h2>
      {volume.original && <p className="volume-original">{volume.original}</p>}
      {volume.quote && <p className="volume-quote">“{volume.quote}”</p>}
      <span className="volume-rule" aria-hidden="true">
        ✦
      </span>
    </section>
  );
}

/** The closing line after the last chapter of a volume. */
export function VolumeEnd({ volume }: { volume: BookVolume }) {
  return (
    <section className="volume-end" aria-label={`End of ${volume.label}`}>
      <span className="volume-rule" aria-hidden="true">
        ✦
      </span>
      <p className="volume-label">End of {volume.label}</p>
      <p className="volume-title">{volume.title}</p>
    </section>
  );
}
