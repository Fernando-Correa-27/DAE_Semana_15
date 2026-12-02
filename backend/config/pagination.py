from rest_framework.pagination import PageNumberPagination


class DefaultPagination(PageNumberPagination):
    """Page-number pagination with an explicit hard ceiling.

    Clients may ask for a larger page with ``?page_size=`` but never above
    ``max_page_size``, so a single request cannot ask for the whole table.
    """

    page_size_query_param = "page_size"
    max_page_size = 100
