function Screenshot({ src, alt }: { src: string; alt: string }) {
  return (
    <img
      src={src}
      alt={alt}
      width="1600"
      height="1000"
      loading="lazy"
      className="h-auto w-full rounded-xl border border-white/15"
    />
  )
}

export function Day() {
  return (
    <section id="day" className="bg-ink px-4 py-20 sm:px-8 lg:py-28">
      <div className="mx-auto max-w-[76rem]">
        <div className="grid items-end gap-x-16 gap-y-4 lg:grid-cols-2">
          <h2 className="text-balance text-4xl font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-5xl">
            See how your day went
          </h2>
          <p className="max-w-[34rem] text-lg leading-snug text-muted-foreground">
            The Overview counts the water, breaks and eye breaks you took, and how many reminders you finished, put off or
            skipped.
          </p>
        </div>
        <div className="mt-10">
          <Screenshot
            src="./screens/overview.webp"
            alt="Overview screen with time left in the shift, today's counts, completion rate and a chart of habits"
          />
        </div>

        <div className="mt-20 grid items-center gap-10 lg:mt-28 lg:grid-cols-[3fr_2fr] lg:gap-16">
          <Screenshot
            src="./screens/working-hours.webp"
            alt="General settings with today's working hours set from 9:16 AM to 6:46 PM"
          />
          <div className="order-first lg:order-none">
            <h3 className="text-balance text-3xl font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-4xl">
              Quiet outside working hours
            </h3>
            <p className="mt-4 text-lg leading-snug text-muted-foreground">
              Reminders run for 9 hours 30 minutes from your first login of the day, and you can change today's hours. The
              ones you miss while you're away are dropped, so they never pile up.
            </p>
            <p className="mt-4 text-lg leading-snug text-muted-foreground">
              If your company uses 3T attendance, your shift can start from your punch-in instead.
            </p>
            <p className="mt-4 text-lg leading-snug text-muted-foreground">
              When the day ends, the sun goes down over your screen and she walks home with her laptop bag.
            </p>
          </div>
        </div>

        <div className="mt-20 grid items-center gap-10 lg:mt-28 lg:grid-cols-[2fr_3fr] lg:gap-16">
          <div>
            <h3 className="text-balance text-3xl font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-4xl">
              Meetings and birthdays too
            </h3>
            <p className="mt-4 text-lg leading-snug text-muted-foreground">
              Add them to jojo's calendar, once or repeating, and she reminds you on time, even outside your shift. Indian
              festivals and holidays are already in it.
            </p>
            <p className="mt-4 text-lg leading-snug text-muted-foreground">
              Connect Google Calendar to see its events next to yours, and to copy over the reminders you choose. This is
              in preview: until Google finishes its review, only invited accounts can connect.
            </p>
          </div>
          <Screenshot
            src="./screens/calendar.webp"
            alt="Calendar for December with festivals, meetings from Google Calendar and a list of what is coming up"
          />
        </div>
      </div>
    </section>
  )
}
