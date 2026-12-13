// Input screens: no navigation bar; each page provides its own back arrow.
export default function FlowLayout({ children }: LayoutProps<"/">) {
  return <div className="mx-auto min-h-dvh max-w-[480px]">{children}</div>;
}
