import logoUrl from "../../../../assets/skip/skip-logo.png";

export function SkipLogo(props: { readonly className?: string }) {
  return <img src={logoUrl} alt="" draggable={false} className={props.className} />;
}
