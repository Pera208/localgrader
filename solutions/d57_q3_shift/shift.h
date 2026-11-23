void shift(int k)
{
	if (mSize <= 1)
		return;

	k = k % (int)mSize;
	if (k < 0)
		k += mSize;
	if (k == 0)
		return;

	node *cur = mHeader;
	for (int i = 0; i < k; i++)
	{
		cur = cur->next;
	}

	mHeader->prev->next = mHeader->next;
	mHeader->next->prev = mHeader->prev;

	mHeader->next = cur->next;
	cur->next->prev = mHeader;
	cur->next = mHeader;
	mHeader->prev = cur;
}
