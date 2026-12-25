// The production icon, whatever this build's channel.
import appIconUrl from "../../../../assets/prod/chapter-web-apple-touch-180.png";

export function ChapterAppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
