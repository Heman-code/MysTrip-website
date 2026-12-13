import HeroSection from "@/components/home/HeroSection";
import UpcomingTrips from "@/components/home/UpcomingTrips";
import TribeGallery from "@/components/home/TribeGallery";
import WhyMysTrip from "@/components/home/WhyMysTrip";
import SundaroneBanner from "@/components/home/SundaroneBanner";
import TestimonialsSection from "@/components/home/TestimonialsSection";
import ComingSoon from "@/components/home/ComingSoon";
import { getCachedUpcomingTrips, toTripCardData } from "@/lib/db/trips";

export default async function HomePage() {
  // Sundarone partnership is paused: its trips stay on /sundarone only, not in the calendar.
  const dbTrips = await getCachedUpcomingTrips("mystrip");
  const allTrips = dbTrips.map(toTripCardData);

  return (
    <>
      <HeroSection />
      <UpcomingTrips featuredTrips={allTrips.slice(0, 3)} totalTripsCount={allTrips.length} />
      <ComingSoon />
      <TribeGallery />
      <WhyMysTrip />
      <SundaroneBanner />
      <TestimonialsSection />
    </>
  );
}
