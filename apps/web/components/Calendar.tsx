'use client';
import {useState, useEffect} from 'react';
import {useTranslations} from 'next-intl';
import { Event } from '@as-sunnah/shared';

export default function Calendar() {
  const t = useTranslations('Home');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [events, setEvents] = useState<Record<string, Event>>({});

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
    fetch(`${apiUrl}/events`)
      .then(res => res.json())
      .then((data: Event[]) => {
        const groupedEvents: Record<string, Event> = {};
        data.forEach((event: Event) => {
          if (event.scheduleStart) {
            const date = new Date(event.scheduleStart).toISOString().split('T')[0];
            groupedEvents[date] = event;
          }
        });
        setEvents(groupedEvents);
      })
      .catch(console.error);
  }, []);

  const dates = Object.keys(events);

  return (
    <div className="container mx-auto px-4 grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="p-6 border rounded shadow-md bg-white">
        {selectedDate ? (
          <div>
            <h3 className="text-xl font-bold">{events[selectedDate]?.title || 'কোন ইভেন্ট নেই'}</h3>
            <p className="mt-2">{events[selectedDate]?.content || 'এই দিনে কোন ইভেন্ট নেই'}</p>
            {events[selectedDate] && (
              <button className="mt-4 bg-primary text-white px-4 py-2 rounded">
                {t('register')}
              </button>
            )}
          </div>
        ) : (
          <p>একটি তারিখ নির্বাচন করুন</p>
        )}
      </div>
      <div className="p-6 border rounded shadow-md bg-white">
        <h3 className="text-xl font-bold mb-4">{t('calendar')}</h3>
        <div className="grid grid-cols-7 gap-2">
          {dates.map((date) => (
            <button
              key={date}
              className={`p-2 rounded ${selectedDate === date ? 'bg-primary text-white' : 'bg-gray-100'}`}
              onClick={() => setSelectedDate(date)}
            >
              {date.split('-')[2]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
