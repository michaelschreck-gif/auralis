import { BrandsPage, brandsMetadata } from "@/components/landing/BrandsPage"

export const dynamic = "force-dynamic"
export const metadata = brandsMetadata("de")

export default function Page() {
  return <BrandsPage locale="de" />
}
