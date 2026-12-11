import { BrandsPage, brandsMetadata } from "@/components/landing/BrandsPage"

export const dynamic = "force-dynamic"
export const metadata = brandsMetadata("fr")

export default function Page() {
  return <BrandsPage locale="fr" />
}
