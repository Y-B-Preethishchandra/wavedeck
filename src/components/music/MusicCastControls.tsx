export interface MusicCastControlsProps {
  trackId: string | null;
  trackTitle: string | null;
  trackArtist: string | null;
  trackAlbum?: string | null;
  trackUri: string | null;
  tintColor: string;
  onNotice?: (message: string) => void;
}

export default function MusicCastControls(_props: MusicCastControlsProps): null {
  return null;
}
