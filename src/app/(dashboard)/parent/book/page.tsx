import BookLessonForm from "@/components/booking/BookLessonForm";

export default function ParentBookPage() {
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Book a Lesson</h2>
        <p className="text-gray-500 mt-1">
          Choose a tutor and time slot for your child.
        </p>
      </div>
      <div className="card p-6">
        <BookLessonForm />
      </div>
    </div>
  );
}
