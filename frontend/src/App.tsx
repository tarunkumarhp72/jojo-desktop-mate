import { Avatars } from '@/components/Avatars'
import { Day } from '@/components/Day'
import { Festivals } from '@/components/Festivals'
import { Footer } from '@/components/Footer'
import { GetJojo } from '@/components/GetJojo'
import { Hero } from '@/components/Hero'
import { Nav } from '@/components/Nav'
import { Questions } from '@/components/Questions'
import { Reminders } from '@/components/Reminders'
import { StarUs } from '@/components/StarUs'

export function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <Reminders />
        <Festivals />
        <Day />
        <Avatars />
        <GetJojo />
        <Questions />
        <StarUs />
      </main>
      <Footer />
    </>
  )
}
