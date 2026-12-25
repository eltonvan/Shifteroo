from rest_framework.pagination import PageNumberPagination


class Pages(PageNumberPagination):
    """50 rows a page; pages that need every row may ask for up to 200 at once."""
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 200
