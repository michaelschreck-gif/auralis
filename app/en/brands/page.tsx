import { BrandsPage, brandsMetadata } from "@/components/landing/BrandsPage"

export const dynamic = "force-dynamic"
export const metadata = brandsMetadata("en")

export default function Page() {
  return <BrandsPage locale="en" />
}
