import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { assessmentsApi } from "@/services/assessments";
import { vacanciesApi } from "@/services/vacancies";
import { cn } from "@/lib/utils";
import {
  ClipboardList,
  Briefcase,
  Users,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Radio,
  Plus,
  ArrowRight,
  TrendingUp,
  Award,
  LayoutGrid,
  BarChart3,
} from "lucide-react";
import type { Assessment, Vacancy, Session } from "@/types";

interface SessionWithAssessment extends Session {
  assessmentName: string;
  assessmentId: number;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [allSessions, setAllSessions] = useState<SessionWithAssessment[]>([]);
  const [recentSessions, setRecentSessions] = useState<SessionWithAssessment[]>([]);
  const [viewMode, setViewMode] = useState<"card" | "chart">("card");
  const [animateChart, setAnimateChart] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (viewMode === "chart") {
      setAnimateChart(false);
      const timer = setTimeout(() => setAnimateChart(true), 60);
      return () => clearTimeout(timer);
    }
  }, [viewMode]);
  const [stats, setStats] = useState({
    totalAssessments: 0,
    totalVacancies: 0,
    totalCandidates: 0,
    completed: 0,
    active: 0,
    pending: 0,
    error: 0,
    completionRate: 0,
  });

  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);
        const [aRes, vRes] = await Promise.all([
          assessmentsApi.list(),
          vacanciesApi.list(),
        ]);

        const loadedAssessments = aRes.data.assessments;
        const loadedVacancies = vRes.data.vacancies;

        setAssessments(loadedAssessments);
        setVacancies(loadedVacancies);

        // Load sessions for each assessment to calculate platform metrics
        const sessionPromises = loadedAssessments.map(async (ass) => {
          try {
            const sRes = await assessmentsApi.getSessions(ass.id);
            return sRes.data.sessions.map((s: Session) => ({
              ...s,
              assessmentName: ass.name,
              assessmentId: ass.id,
            }));
          } catch {
            return [];
          }
        });

        const sessionArrays = await Promise.all(sessionPromises);
        const loadedSessions: SessionWithAssessment[] = sessionArrays.flat();

        // Sort by id / started_at descending for recent activity
        loadedSessions.sort((a, b) => b.id - a.id);
        setAllSessions(loadedSessions);
        setRecentSessions(loadedSessions.slice(0, 5));

        // Compute metrics
        const totalCandidates = loadedSessions.length;
        const completed = loadedSessions.filter(
          (s) => s.status === "ended" && s.end_reason !== "error"
        ).length;
        const active = loadedSessions.filter((s) => s.status === "active").length;
        const pending = loadedSessions.filter((s) => s.status === "pending").length;
        const errorCount = loadedSessions.filter(
          (s) => s.status === "ended" && s.end_reason === "error"
        ).length;

        const completionRate =
          totalCandidates > 0
            ? Math.round((completed / totalCandidates) * 100)
            : 0;

        setStats({
          totalAssessments: loadedAssessments.length,
          totalVacancies: loadedVacancies.length,
          totalCandidates,
          completed,
          active,
          pending,
          error: errorCount,
          completionRate,
        });
      } catch (err) {
        console.error("Failed to load dashboard data:", err);
        setError("Failed to load dashboard data. Please try refreshing the page.");
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, []);

  if (error) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center space-y-4">
        <AlertTriangle className="h-8 w-8 text-destructive mx-auto" />
        <h2 className="text-lg font-semibold">Unable to Load Dashboard</h2>
        <p className="text-sm text-muted-foreground">{error}</p>
        <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Clean Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard Overview</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Real-time summary of candidate sessions, assessment performance, and hiring metrics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/vacancies/new")}
            className="text-xs"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            New Vacancy
          </Button>
          <Button
            size="sm"
            onClick={() => navigate("/assessments/new")}
            className="text-xs"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            New Assessment
          </Button>
        </div>
      </div>

      {/* KPI Stats & Analytics Section */}
      <div className="space-y-4">
        {/* Toggle Control Header */}
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Performance & Status Analytics
          </h2>
          <div className="flex items-center bg-muted/80 p-0.5 rounded-lg border border-border/50 text-xs">
            <button
              onClick={() => setViewMode("card")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-all",
                viewMode === "card"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Cards</span>
            </button>
            <button
              onClick={() => setViewMode("chart")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-md font-medium transition-all",
                viewMode === "chart"
                  ? "bg-white text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Graphic Charts</span>
            </button>
          </div>
        </div>

        {/* View Mode: Cards */}
        {viewMode === "card" ? (
          <>
            {/* KPI Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Total Assessments */}
              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 border-border/60">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Assessments</span>
                    <div className="p-2 rounded-lg bg-teal-500/10 text-teal-600">
                      <ClipboardList className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight">{stats.totalAssessments}</span>
                    <span className="text-xs text-muted-foreground">templates</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Active interview setups</p>
                </CardContent>
              </Card>

              {/* Active Vacancies */}
              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 border-border/60">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Vacancies</span>
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-600">
                      <Briefcase className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight">{stats.totalVacancies}</span>
                    <span className="text-xs text-muted-foreground">roles</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Job role positions</p>
                </CardContent>
              </Card>

              {/* Total Candidates */}
              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 border-border/60">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Total Candidates</span>
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-600">
                      <Users className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight">{stats.totalCandidates}</span>
                    <span className="text-xs text-muted-foreground">sessions</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">Invited applicants</p>
                </CardContent>
              </Card>

              {/* Completion Rate */}
              <Card className="hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 border-border/60">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Completion Rate</span>
                    <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-2xl font-bold tracking-tight">{stats.completionRate}%</span>
                    <span className="text-xs text-emerald-600 font-medium">{stats.completed} done</span>
                  </div>
                  <Progress value={stats.completionRate} className="h-1.5 mt-2.5 bg-emerald-100" />
                </CardContent>
              </Card>
            </div>

            {/* Candidate Status Distribution Panel */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center justify-between">
                  <span>Session Status Breakdown</span>
                  <span className="text-xs font-normal text-muted-foreground">Real-time candidate metrics</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Completed
                    </div>
                    <div className="mt-2 text-xl font-bold text-emerald-900">{stats.completed}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-100 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-teal-700 font-medium">
                      <Radio className="w-3.5 h-3.5 text-teal-600 animate-pulse" />
                      Live Now
                    </div>
                    <div className="mt-2 text-xl font-bold text-teal-900">{stats.active}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-100 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-amber-700 font-medium">
                      <Clock className="w-3.5 h-3.5" />
                      Awaiting
                    </div>
                    <div className="mt-2 text-xl font-bold text-amber-900">{stats.pending}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-100 flex flex-col justify-between">
                    <div className="flex items-center gap-1.5 text-xs text-rose-700 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Tech Error
                    </div>
                    <div className="mt-2 text-xl font-bold text-rose-900">{stats.error}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          /* View Mode: Graphic Charts */
          <div className="space-y-4 animate-in fade-in duration-300">
            {/* Chart 1: Candidate Status Stacked Bar Chart */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold flex items-center justify-between">
                  <span>Candidate Session Status Distribution (Graphic View)</span>
                  <span className="text-xs font-normal text-muted-foreground">{stats.totalCandidates} total sessions</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Horizontal Stacked Bar */}
                <div className="space-y-2">
                  <div className="h-6 w-full bg-muted rounded-lg overflow-hidden flex shadow-inner">
                    {stats.totalCandidates > 0 ? (
                      <>
                        <div
                          style={{ width: animateChart ? `${(stats.completed / stats.totalCandidates) * 100}%` : "0%" }}
                          className="bg-emerald-500 hover:bg-emerald-400 transition-all duration-700 ease-out relative group cursor-pointer"
                          title={`Completed: ${stats.completed} candidate(s)`}
                        />
                        <div
                          style={{ width: animateChart ? `${(stats.active / stats.totalCandidates) * 100}%` : "0%" }}
                          className="bg-teal-500 hover:bg-teal-400 transition-all duration-700 ease-out relative group cursor-pointer"
                          title={`Live Now: ${stats.active} candidate(s)`}
                        />
                        <div
                          style={{ width: animateChart ? `${(stats.pending / stats.totalCandidates) * 100}%` : "0%" }}
                          className="bg-amber-400 hover:bg-amber-300 transition-all duration-700 ease-out relative group cursor-pointer"
                          title={`Awaiting: ${stats.pending} candidate(s)`}
                        />
                        <div
                          style={{ width: animateChart ? `${(stats.error / stats.totalCandidates) * 100}%` : "0%" }}
                          className="bg-rose-500 hover:bg-rose-400 transition-all duration-700 ease-out relative group cursor-pointer"
                          title={`Tech Error: ${stats.error} candidate(s)`}
                        />
                      </>
                    ) : (
                      <div className="w-full h-full bg-muted flex items-center justify-center text-[11px] text-muted-foreground">
                        No candidate data recorded
                      </div>
                    )}
                  </div>

                  {/* Legend Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-emerald-500 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Completed</div>
                        <div className="text-[11px] text-muted-foreground">
                          {stats.completed} ({stats.totalCandidates > 0 ? Math.round((stats.completed / stats.totalCandidates) * 100) : 0}%)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-teal-500 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Live Now</div>
                        <div className="text-[11px] text-muted-foreground">
                          {stats.active} ({stats.totalCandidates > 0 ? Math.round((stats.active / stats.totalCandidates) * 100) : 0}%)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-amber-400 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Awaiting</div>
                        <div className="text-[11px] text-muted-foreground">
                          {stats.pending} ({stats.totalCandidates > 0 ? Math.round((stats.pending / stats.totalCandidates) * 100) : 0}%)
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded bg-rose-500 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Tech Error</div>
                        <div className="text-[11px] text-muted-foreground">
                          {stats.error} ({stats.totalCandidates > 0 ? Math.round((stats.error / stats.totalCandidates) * 100) : 0}%)
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Vertical Bar Chart: Assessment Volume */}
                {assessments.length > 0 && (
                  <div className="pt-4 border-t space-y-3">
                    <div className="text-xs font-semibold text-foreground">Candidate Volume per Assessment</div>
                    <div className="space-y-3">
                      {assessments.map((ass) => {
                        const count = allSessions.filter((s) => s.assessmentId === ass.id).length;
                        const maxCount = Math.max(...assessments.map((a) => allSessions.filter((s) => s.assessmentId === a.id).length), 1);
                        const widthPct = Math.max(Math.round((count / maxCount) * 100), 4);

                        return (
                          <div key={ass.id} className="space-y-1 group">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium truncate max-w-[200px] sm:max-w-xs group-hover:text-teal-600 transition-colors">
                                {ass.name}
                              </span>
                              <span className="text-muted-foreground font-mono">{count} candidates</span>
                            </div>
                            <div className="h-3 w-full bg-muted rounded-full overflow-hidden p-0.5">
                              <div
                                style={{ width: animateChart ? `${widthPct}%` : "0%" }}
                                className="h-full bg-gradient-to-r from-teal-600 to-emerald-500 rounded-full transition-all duration-700 ease-out group-hover:brightness-110"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* Recent Candidate Activity & Quick Actions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Sessions List (Span 2) */}
        <Card className="lg:col-span-2 border-border/60 shadow-sm">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">Recent Candidate Sessions</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("/assessments")}
              className="text-xs text-muted-foreground hover:text-foreground h-8 px-2"
            >
              View all <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </CardHeader>
          <CardContent className="p-0 divide-y">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full rounded-md" />
                ))}
              </div>
            ) : recentSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No recent candidate activity recorded yet.
              </div>
            ) : (
              recentSessions.map((session) => {
                const isLive = session.status === "active";
                const isEnded = session.status === "ended";
                const isError = isEnded && session.end_reason === "error";
                const isCompleted = isEnded && session.end_reason !== "error";
                const displayName = session.candidate_name || `Candidate #${session.id}`;

                return (
                  <div
                    key={session.id}
                    className="p-4 flex items-center justify-between hover:bg-muted/40 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-medium">{displayName}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-2">
                        <span>{session.assessmentName}</span>
                        {session.started_at && (
                          <>
                            <span>·</span>
                            <span>{new Date(session.started_at).toLocaleDateString()}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {session.status === "pending" && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          Awaiting
                        </span>
                      )}
                      {isLive && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-700 border border-teal-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                          Live
                        </span>
                      )}
                      {isCompleted && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Completed
                        </span>
                      )}
                      {isError && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          Tech Error
                        </span>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs"
                        onClick={() => navigate(`/assessments/${session.assessmentId}/invite`)}
                      >
                        Details
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Platform Overview Summary (Span 1) */}
        <Card className="border-border/60 shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Award className="w-4 h-4 text-teal-600" />
              Platform Highlights
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3.5 text-xs text-muted-foreground flex-1">
            <div className="p-3 rounded-lg bg-muted/50 space-y-1">
              <div className="font-medium text-foreground">AI Voice Interviews</div>
              <p>Conducts interactive, natural voice interviews to evaluate candidate skills and domain expertise in real time.</p>
            </div>

            <div className="p-3 rounded-lg bg-muted/50 space-y-1">
              <div className="font-medium text-foreground">Instant Fit/Gap Analytics</div>
              <p>Automatically generates candidate competency portfolios and job role matching reports right after interviews.</p>
            </div>

            <div className="p-3 rounded-lg bg-muted/50 space-y-1">
              <div className="font-medium text-foreground">Secure Company Workspaces</div>
              <p>Protects candidate data with enterprise privacy controls and dedicated multi-tenant organizational security.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
