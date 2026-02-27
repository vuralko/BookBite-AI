import Link from "next/link";
import {
  UtensilsCrossed,
  MessageSquare,
  Calendar,
  Users,
  BarChart3,
  ArrowRight,
  Sparkles,
  Globe,
  Shield,
} from "lucide-react";

const features = [
  {
    icon: MessageSquare,
    title: "Smart Booking via Chat",
    description:
      "Customers book directly through WhatsApp and Instagram. Our AI handles the conversation, confirms availability, and creates reservations automatically.",
  },
  {
    icon: Calendar,
    title: "Table Management",
    description:
      "Visual floor plan with real-time table status. Assign tables, manage capacity, and optimize seating across sections and time slots.",
  },
  {
    icon: Users,
    title: "Customer Insights",
    description:
      "Build rich customer profiles with dietary preferences, allergies, visit history, and spending patterns. Personalize every dining experience.",
  },
  {
    icon: BarChart3,
    title: "Analytics Dashboard",
    description:
      "Track reservation trends, peak hours, no-show rates, and source channels. Make data-driven decisions to grow your restaurant.",
  },
  {
    icon: Sparkles,
    title: "AI-Powered Responses",
    description:
      "Our AI knows your menu, policies, and promotions. It answers customer questions, suggests dishes, and handles bookings 24/7.",
  },
  {
    icon: Globe,
    title: "Multi-Platform",
    description:
      "Connect WhatsApp Business and Instagram in minutes. Manage all conversations from a single dashboard with auto or manual mode.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-100">
                <UtensilsCrossed className="h-5 w-5 text-orange-600" />
              </div>
              <span className="text-lg font-bold text-gray-900">
                BookBite AI
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900 transition-colors"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="px-5 py-2.5 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors shadow-sm"
              >
                Get Started
              </Link>
            </div>
          </div>
        </div>
      </nav>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-orange-50/50 to-white" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-28">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-sm font-medium mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              AI-Powered Restaurant Platform
            </div>
            <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight text-gray-900 leading-[1.1]">
              AI-Powered{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-600 to-amber-500">
                Restaurant
              </span>{" "}
              Reservations
            </h1>
            <p className="mt-6 text-lg sm:text-xl text-gray-600 leading-relaxed max-w-2xl mx-auto">
              Let AI handle your bookings on WhatsApp and Instagram while you
              focus on creating amazing dining experiences. Smart table
              management, customer insights, and analytics in one platform.
            </p>
            <div className="mt-10 flex items-center justify-center gap-4">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 px-8 py-3.5 text-base font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl transition-all shadow-lg shadow-orange-200 hover:shadow-xl hover:shadow-orange-200"
              >
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 px-8 py-3.5 text-base font-semibold text-gray-700 bg-white hover:bg-gray-50 rounded-xl transition-colors border border-gray-200 shadow-sm"
              >
                Login
              </Link>
            </div>
            <div className="mt-8 flex items-center justify-center gap-6 text-sm text-gray-500">
              <span className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-green-500" />
                14-day free trial
              </span>
              <span className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-green-500" />
                No credit card required
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 bg-gray-50/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">
              Everything you need to manage reservations
            </h2>
            <p className="mt-4 text-lg text-gray-600 max-w-2xl mx-auto">
              From AI-powered booking to detailed analytics, BookBite gives you
              complete control over your restaurant operations.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-100 mb-4">
                  <feature.icon className="h-6 w-6 text-orange-600" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {feature.title}
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold text-gray-900">
              How it works
            </h2>
            <p className="mt-4 text-lg text-gray-600">
              Get started in three simple steps
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            {[
              {
                step: "1",
                title: "Connect Your Channels",
                description:
                  "Link your WhatsApp Business and Instagram accounts in just a few clicks.",
              },
              {
                step: "2",
                title: "Set Up Your Restaurant",
                description:
                  "Add your menu, tables, operating hours, and booking policies. Train the AI with your FAQs.",
              },
              {
                step: "3",
                title: "Start Receiving Bookings",
                description:
                  "Customers message you on WhatsApp or Instagram. The AI handles everything automatically.",
              },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white text-xl font-bold mb-4 shadow-lg shadow-orange-200">
                  {item.step}
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {item.title}
                </h3>
                <p className="text-gray-600 text-sm leading-relaxed">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 bg-gradient-to-br from-orange-600 to-amber-500">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Ready to transform your reservations?
          </h2>
          <p className="text-orange-100 text-lg mb-8 max-w-2xl mx-auto">
            Join restaurants already using BookBite AI to automate bookings,
            delight customers, and grow their business.
          </p>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 px-8 py-3.5 text-base font-semibold text-orange-600 bg-white hover:bg-orange-50 rounded-xl transition-colors shadow-lg"
          >
            Start Your Free Trial
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="py-12 bg-gray-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600">
                <UtensilsCrossed className="h-4 w-4 text-white" />
              </div>
              <span className="text-sm font-semibold text-white">
                BookBite AI
              </span>
            </div>
            <p className="text-sm text-gray-500">
              &copy; {new Date().getFullYear()} BookBite AI. All rights
              reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
