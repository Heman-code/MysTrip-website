import HeroSection from "@/components/home/HeroSection";
import ContestSection from "@/components/contest/ContestSection";
import UpcomingTrips from "@/components/home/UpcomingTrips";
import TribeGallery from "@/components/home/TribeGallery";
import WhyMysTrip from "@/components/home/WhyMysTrip";
import TestimonialsSection from "@/components/home/TestimonialsSection";
import ComingSoon from "@/components/home/ComingSoon";
import type { Metadata } from "next";
import { getCachedUpcomingTrips, toTripCardData } from "@/lib/db/trips";
import { getCachedApprovedReviews } from "@/lib/db/reviews";

export const metadata: Metadata = {
  alternates: { canonical: "https://www.mystrip.in" },
};

export default async function HomePage() {
  // Sundarone partnership is paused: its trips stay on /sundarone only, not in the calendar.
  const [dbTrips, reviews] = await Promise.all([getCachedUpcomingTrips("mystrip"), getCachedApprovedReviews()]);
  const allTrips = dbTrips.map(toTripCardData);

  return (
    <>
      <HeroSection />
      <ContestSection place="home" />
      <UpcomingTrips featuredTrips={allTrips.slice(0, 3)} totalTripsCount={allTrips.length} />
      <ComingSoon />
      <TribeGallery />
      <WhyMysTrip />
      <TestimonialsSection reviews={reviews} />
    </>
  );
}
