import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <h1 className="lp-h1">Page Not Found</h1>
      <Link href="/" className="s-btn s-btn-main mt-5">See All Leads</Link>
    </div>
  );
}
