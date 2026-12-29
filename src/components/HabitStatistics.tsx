import { useMemo, useState } from 'react';
import { Flame, TrendingUp, Calendar, Target } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, LineChart, Line } from 'recharts';
import { ChartContainer } from '@/components/ui/chart';
import { cn } from '@/lib/utils';

interface Habit {
  id: string;
  name: string;
  icon: string;
  completedWeeks: Record<string, boolean[]>;
  activeDays: boolean[];
  category?: string;
  weeklyHistory?: { week: string; completionRate: number }[];
}

interface HabitStatisticsProps {
  habits: Habit[];
}


/**
 * Week key exactly as the rest of the app writes/reads it
 * (Index.tsx / HabitTable / MonthlyHabitCalendar): ISO week
 * number combined with the *calendar* year of the date.
 * Matching this quirk is required to read existing data.
 */
const getWeekKey = (date: Date): string => {
  const year = date.getFullYear();
  const tmp = new Date(date.getTime());
  tmp.setHours(0, 0, 0, 0);
  tmp.setDate(tmp.getDate() + 3 - ((tmp.getDay() + 6) % 7));
  const week1 = new Date(tmp.getFullYear(), 0, 4);
  const weekNo = 1 + Math.round(((tmp.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
  return `${year}-W${String(weekNo).padStart(2, '0')}`;
};

/** Shift a YYYY-Www key by whole weeks, 52-week wrap like Index week nav. */
const shiftWeekKey = (key: string, delta: number): string => {
  const [yearStr, weekStr] = key.split('-W');
  let year = parseInt(yearStr, 10);
  let week = parseInt(weekStr, 10) + delta;
  while (week < 1) { year -= 1; week += 52; }
  while (week > 52) { year += 1; week -= 52; }
  return `${year}-W${String(week).padStart(2, '0')}`;
};

const dayIndexMonFirst = (date: Date): number => (date.getDay() === 0 ? 6 : date.getDay() - 1);

const HabitStatistics = ({ habits }: HabitStatisticsProps) => {
  const [view, setView] = useState<'weekly' | 'monthly'>('weekly');

  const stats = useMemo(() => {
    let totalCompleted = 0;
    let totalActive = 0;
    let longestStreak = 0;
    const today = new Date();
    const weekKey = getWeekKey(today);

    habits.forEach(habit => {
      const activeDays = habit.activeDays || Array(7).fill(true);
      const completedArr = habit.completedWeeks?.[weekKey] || Array(7).fill(false);
      completedArr.forEach((completed, i) => {
        if (activeDays[i]) {
          totalActive++;
          if (completed) totalCompleted++;
        }
      });

      // Best streak across weeks (read-only): walk real calendar
      // days up to today, reading each day with the same per-date
      // week key the grid uses. Inactive days don't break a streak.
      let run = 0;
      let best = 0;
      const cursor = new Date(today);
      cursor.setHours(0, 0, 0, 0);
      cursor.setDate(cursor.getDate() - 729);
      for (let offset = 0; offset < 730; offset++) {
        const dayIdx = dayIndexMonFirst(cursor);
        if (activeDays[dayIdx]) {
          const done = habit.completedWeeks?.[getWeekKey(cursor)]?.[dayIdx] ?? false;
          run = done ? run + 1 : 0;
          if (run > best) best = run;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      if (best > longestStreak) longestStreak = best;
    });

    const completionRate = totalActive > 0 ? Math.round((totalCompleted / totalActive) * 100) : 0;

    return { totalCompleted, totalActive, completionRate, longestStreak };
  }, [habits]);

  const weeklyChartData = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekKey = getWeekKey(new Date());
    return days.map((day, index) => {
      let completed = 0;
      let active = 0;
      habits.forEach(habit => {
        const activeDays = habit.activeDays || Array(7).fill(true);
        const completedArr = habit.completedWeeks?.[weekKey] || Array(7).fill(false);
        if (activeDays[index]) {
          active++;
          if (completedArr[index]) completed++;
        }
      });
      const rate = active > 0 ? Math.round((completed / active) * 100) : 0;
      return { day, rate, completed, active };
    });
  }, [habits]);

  const monthlyChartData = useMemo(() => {
    // Real last-4-weeks rates computed from completedWeeks.
    const currentKey = getWeekKey(new Date());
    return [-3, -2, -1, 0].map((delta) => {
      const key = shiftWeekKey(currentKey, delta);
      let completed = 0;
      let active = 0;
      habits.forEach(habit => {
        const activeDays = habit.activeDays || Array(7).fill(true);
        const completedArr = habit.completedWeeks?.[key] || Array(7).fill(false);
        completedArr.forEach((done, i) => {
          if (activeDays[i]) {
            active++;
            if (done) completed++;
          }
        });
      });
      return {
        week: `W${key.split('-W')[1]}`,
        rate: active > 0 ? Math.round((completed / active) * 100) : 0,
      };
    });
  }, [habits]);

  const chartConfig = {
    rate: {
      label: "Completion %",
      color: "hsl(var(--accent))",
    },
  };

  // Get current day index (0 = Monday)
  const today = new Date();
  const currentDayIndex = today.getDay() === 0 ? 6 : today.getDay() - 1;

  return (
    <div className="row-enter bg-popover rounded-2xl border border-border/50 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-accent" />
          {view === 'weekly' ? 'Weekly' : 'Monthly'} Statistics
        </h3>
        <div className="relative flex gap-1 bg-muted/50 rounded-lg p-0.5">
          <span aria-hidden="true" className="absolute top-0.5 bottom-0.5 w-[calc(50%-4px)] rounded-md bg-accent transition-all duration-300 [transition-timing-function:cubic-bezier(0.34,1.3,0.64,1)]" style={{ left: view === 'weekly' ? 2 : 'calc(50% + 2px)' }} />
          <button
            onClick={() => setView('weekly')}
            className={cn(
              "relative z-[1] px-2.5 py-1 text-xs font-medium rounded-md transition-colors",
              view === 'weekly'
                ? "text-accent-foreground" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Weekly
          </button>
          <button
            onClick={() => setView('monthly')}
            className={cn(
              "relative z-[1] px-2.5 py-1 text-xs font-medium rounded-md transition-colors",
              view === 'monthly'
                ? "text-accent-foreground" 
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Monthly
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-muted/50 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-accent mb-1">
            <Target className="w-4 h-4" />
          </div>
          <p className="text-xl font-semibold text-foreground"><span key={stats.completionRate} className="number-pop">{stats.completionRate}%</span></p>
          <p className="text-xs text-muted-foreground">Completion</p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-orange-500 mb-1">
            <Flame className="w-4 h-4" />
          </div>
          <p className="text-xl font-semibold text-foreground"><span key={stats.longestStreak} className="number-pop">{stats.longestStreak}</span></p>
          <p className="text-xs text-muted-foreground">Best Streak</p>
        </div>
        <div className="bg-muted/50 rounded-xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-primary mb-1">
            <Calendar className="w-4 h-4" />
          </div>
          <p className="text-xl font-semibold text-foreground"><span key={`${stats.totalCompleted}/${stats.totalActive}`} className="number-pop">{stats.totalCompleted}/{stats.totalActive}</span></p>
          <p className="text-xs text-muted-foreground">This Week</p>
        </div>
      </div>

      {/* Chart */}
      <div className="h-32">
        <ChartContainer config={chartConfig} className="h-full w-full">
          <ResponsiveContainer width="100%" height="100%">
            {view === 'weekly' ? (
              <BarChart data={weeklyChartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                <XAxis 
                  dataKey="day" 
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis 
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 100]}
                />
                <Bar dataKey="rate" radius={[4, 4, 0, 0]}>
                  {weeklyChartData.map((_, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={index === currentDayIndex ? 'hsl(var(--accent))' : 'hsl(var(--muted-foreground) / 0.3)'} 
                    />
                  ))}
                </Bar>
              </BarChart>
            ) : (
              <LineChart data={monthlyChartData} margin={{ top: 5, right: 5, left: -20, bottom: 5 }}>
                <XAxis 
                  dataKey="week" 
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis 
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 100]}
                />
                <Line 
                  type="monotone" 
                  dataKey="rate" 
                  stroke="hsl(var(--accent))" 
                  strokeWidth={2}
                  dot={{ fill: 'hsl(var(--accent))', strokeWidth: 0, r: 4 }}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      <p className="text-xs text-muted-foreground text-center">
        {view === 'weekly' ? 'Stats reset weekly • Current week progress' : 'Last 4 weeks trend'}
      </p>
    </div>
  );
};

export default HabitStatistics;
