import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/components/AuthProvider";
import { apiFetch } from "@/lib/neon";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Review = { id: string; email: string; college_name: string; rating: number; review: string; created_at: string };

export default function AdminReviewsPage() {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (user?.email !== "admin@esasapp.com") return;
    apiFetch("/admin/reviews").then((result) => setReviews(result.reviews)).catch((err) => setError(err.message || "Unable to load reviews")).finally(() => setLoading(false));
  }, [user?.email]);
  if (user?.email !== "admin@esasapp.com") return <Navigate to="/dashboard" replace />;
  return <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">Customer reviews</h1><p className="text-sm text-muted-foreground">Feedback submitted by institutions.</p></div><Button variant="outline" asChild><Link to="/admin">Back to admin</Link></Button></div>
    {loading ? <p>Loading reviews...</p> : error ? <p className="text-destructive">{error}</p> : reviews.length === 0 ? <p className="text-muted-foreground">No reviews submitted yet.</p> : <div className="space-y-3">{reviews.map((item) => <Card key={item.id}><CardHeader><CardTitle className="flex flex-wrap justify-between gap-2 text-base"><span>{item.college_name || item.email}</span><span className="text-amber-500" aria-label={`${item.rating} out of 5 stars`}>{"★".repeat(item.rating)}{"☆".repeat(5 - item.rating)}</span></CardTitle><p className="text-sm text-muted-foreground">{item.email} · {new Date(item.created_at).toLocaleDateString()}</p></CardHeader><CardContent><p className="whitespace-pre-wrap text-sm">{item.review || "No written feedback."}</p></CardContent></Card>)}</div>}
  </main>;
}
