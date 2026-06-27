const express = require('express');
const db = require('../../db/database');

const router = express.Router();

// GET /books
// Return all books. Optional query param: ?author_id=<id>
router.get('/', (req, res) => {
  try {
    const authorId = req.query.author_id;
    let books;
    if (authorId) {
      books = db.prepare('SELECT * FROM books WHERE author_id = ?').all(authorId);
    } else {
      books = db.prepare('SELECT * FROM books').all();
    }
    
    // Add nested author data
    for (const book of books) {
      book.author = db.prepare('SELECT * FROM authors WHERE id = ?').get(book.author_id);
    }
    
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /books/:id
// Return a single book including its author info. 404 if not found.
router.get('/:id', (req, res) => {
  try {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }
    
    book.author = db.prepare('SELECT * FROM authors WHERE id = ?').get(book.author_id);
    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /books
// Create a new book. Body: { title, year?, author_id }
// Respond 201 with the created book. 404 if author_id does not exist.
router.post('/', (req, res) => {
  try {
    const { title, year, author_id } = req.body;
    if (!title || author_id === undefined) {
      return res.status(400).json({ error: 'title and author_id are required' });
    }
    
    // Verify author exists
    const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(author_id);
    if (!author) {
      return res.status(404).json({ error: 'Author not found' });
    }
    
    const info = db.prepare('INSERT INTO books (title, year, author_id) VALUES (?, ?, ?)').run(title, year !== undefined ? year : null, author_id);
    const newBook = db.prepare('SELECT * FROM books WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(newBook);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /books/:id
// Update title, year, or author_id. Body: { title?, year?, author_id? }
// Respond 200 with the updated book. 404 if not found.
router.patch('/:id', (req, res) => {
  try {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }
    
    const title = req.body.title !== undefined ? req.body.title : book.title;
    const year = req.body.year !== undefined ? req.body.year : book.year;
    const author_id = req.body.author_id !== undefined ? req.body.author_id : book.author_id;
    
    if (req.body.author_id !== undefined) {
      // Verify updated author exists
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(author_id);
      if (!author) {
        return res.status(404).json({ error: 'Author not found' });
      }
    }
    
    db.prepare('UPDATE books SET title = ?, year = ?, author_id = ? WHERE id = ?').run(title, year, author_id, req.params.id);
    const updatedBook = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    res.json(updatedBook);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /books/:id
// Delete a book. 204 on success. 404 if not found.
router.delete('/:id', (req, res) => {
  try {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
    if (!book) {
      return res.status(404).json({ error: 'Book not found' });
    }
    db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
