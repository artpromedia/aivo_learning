import { Trust } from "@/components/gate3/PublicPages";
import type { Metadata } from "next";
export const metadata: Metadata = {title: "Service providers | Aivo Learning", alternates: {canonical:"/trust/subprocessors"}};
export default function Page() {return <Trust page="providers" />;}
