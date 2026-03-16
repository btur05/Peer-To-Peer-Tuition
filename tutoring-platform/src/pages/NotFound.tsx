import { Link } from 'react-router-dom'
import { Button } from '../components/ui/button'
import { FileQuestion, ArrowLeft } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 text-center">
      {/* Icon */}
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-blue-50 mb-6">
        <FileQuestion className="h-10 w-10 text-blue-600" />
      </div>

      {/* Heading */}
      <h1 className="text-6xl font-extrabold text-gray-900 mb-2">404</h1>
      <h2 className="text-2xl font-semibold text-gray-700 mb-3">Page not found</h2>
      <p className="max-w-sm text-gray-500 mb-8">
        Sorry, we couldn&apos;t find the page you&apos;re looking for. It may have been moved,
        deleted, or you may have mistyped the URL.
      </p>

      {/* CTA */}
      <Button asChild>
        <Link to="/">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to home
        </Link>
      </Button>
    </div>
  )
}
