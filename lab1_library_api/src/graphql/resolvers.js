const { GraphQLError } = require('graphql');
const db = require('../../db/database');

const resolvers = {
  Query: {
    authors: (_, { limit, offset }) => {
      let query = 'SELECT * FROM authors';
      const params = [];
      if (limit !== undefined && limit !== null) {
        query += ' LIMIT ?';
        params.push(limit);
        if (offset !== undefined && offset !== null) {
          query += ' OFFSET ?';
          params.push(offset);
        }
      } else if (offset !== undefined && offset !== null) {
        query += ' LIMIT -1 OFFSET ?';
        params.push(offset);
      }
      return db.prepare(query).all(...params);
    },
    author: (_, { id }) => {
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(id) || null;
    },
    books: (_, { authorId, limit, offset }) => {
      let query = 'SELECT * FROM books';
      const params = [];
      const conditions = [];
      if (authorId !== undefined && authorId !== null) {
        conditions.push('author_id = ?');
        params.push(authorId);
      }
      if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
      }
      if (limit !== undefined && limit !== null) {
        query += ' LIMIT ?';
        params.push(limit);
        if (offset !== undefined && offset !== null) {
          query += ' OFFSET ?';
          params.push(offset);
        }
      } else if (offset !== undefined && offset !== null) {
        query += ' LIMIT -1 OFFSET ?';
        params.push(offset);
      }
      return db.prepare(query).all(...params);
    },
    book: (_, { id }) => {
      return db.prepare('SELECT * FROM books WHERE id = ?').get(id) || null;
    },
    loans: (_, { returned }) => {
      let query = 'SELECT * FROM loans';
      if (returned === true) {
        query += ' WHERE returned_at IS NOT NULL';
      } else if (returned === false) {
        query += ' WHERE returned_at IS NULL';
      }
      return db.prepare(query).all();
    },
    loan: (_, { id }) => {
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(id) || null;
    },
  },
  Mutation: {
    createAuthor: (_, { name, bio }) => {
      const result = db.prepare('INSERT INTO authors (name, bio) VALUES (?, ?)').run(name, bio || null);
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(result.lastInsertRowid);
    },
    updateAuthor: (_, { id, name, bio }) => {
      const current = db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
      if (!current) return null;
      const newName = name !== undefined ? name : current.name;
      const newBio = bio !== undefined ? bio : current.bio;
      db.prepare('UPDATE authors SET name = ?, bio = ? WHERE id = ?').run(newName, newBio, id);
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
    },
    deleteAuthor: (_, { id }) => {
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(id);
      if (!author) return false;
      
      // Get all books of this author to delete their loans first to prevent FK constraint failures
      const books = db.prepare('SELECT id FROM books WHERE author_id = ?').all(id);
      const bookIds = books.map(b => b.id);
      if (bookIds.length > 0) {
        const placeholders = bookIds.map(() => '?').join(',');
        db.prepare(`DELETE FROM loans WHERE book_id IN (${placeholders})`).run(...bookIds);
      }
      
      const result = db.prepare('DELETE FROM authors WHERE id = ?').run(id);
      return result.changes > 0;
    },
    createBook: (_, { title, year, authorId }) => {
      // Throw if authorId does not exist
      const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(authorId);
      if (!author) {
        throw new GraphQLError('Author not found');
      }
      const result = db.prepare('INSERT INTO books (title, year, author_id) VALUES (?, ?, ?)').run(title, year !== undefined ? year : null, authorId);
      return db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid);
    },
    updateBook: (_, { id, title, year, authorId }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
      if (!book) return null;
      
      const newTitle = title !== undefined ? title : book.title;
      const newYear = year !== undefined ? year : book.year;
      const newAuthorId = authorId !== undefined ? authorId : book.author_id;
      
      if (authorId !== undefined) {
        const author = db.prepare('SELECT * FROM authors WHERE id = ?').get(authorId);
        if (!author) {
          throw new GraphQLError('Author not found');
        }
      }
      
      db.prepare('UPDATE books SET title = ?, year = ?, author_id = ? WHERE id = ?').run(newTitle, newYear, newAuthorId, id);
      return db.prepare('SELECT * FROM books WHERE id = ?').get(id);
    },
    deleteBook: (_, { id }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
      if (!book) return false;
      
      // Delete associated loans first to prevent FK constraint failures
      db.prepare('DELETE FROM loans WHERE book_id = ?').run(id);
      const result = db.prepare('DELETE FROM books WHERE id = ?').run(id);
      return result.changes > 0;
    },
    checkoutBook: (_, { bookId, borrowerName }) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId);
      if (!book) {
        throw new GraphQLError('Book not found');
      }
      const activeLoan = db.prepare('SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL').get(bookId);
      if (activeLoan) {
        throw new GraphQLError('Book is already on active loan');
      }
      const result = db.prepare('INSERT INTO loans (book_id, borrower_name) VALUES (?, ?)').run(bookId, borrowerName);
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(result.lastInsertRowid);
    },
    returnBook: (_, { loanId }) => {
      const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(loanId);
      if (!loan) {
        throw new GraphQLError('Loan not found');
      }
      if (loan.returned_at !== null) {
        throw new GraphQLError('Book already returned');
      }
      const today = new Date().toISOString().split('T')[0];
      db.prepare('UPDATE loans SET returned_at = ? WHERE id = ?').run(today, loanId);
      return db.prepare('SELECT * FROM loans WHERE id = ?').get(loanId);
    },
  },
  Author: {
    books: (parent) => {
      return db.prepare('SELECT * FROM books WHERE author_id = ?').all(parent.id);
    },
  },
  Book: {
    author: (parent) => {
      return db.prepare('SELECT * FROM authors WHERE id = ?').get(parent.author_id);
    },
    activeLoans: (parent) => {
      return db.prepare('SELECT * FROM loans WHERE book_id = ? AND returned_at IS NULL').all(parent.id);
    },
  },
  Loan: {
    book: (parent) => {
      return db.prepare('SELECT * FROM books WHERE id = ?').get(parent.book_id);
    },
    borrowerName: (parent) => {
      return parent.borrower_name;
    },
    loanedAt: (parent) => {
      return parent.loaned_at;
    },
    returnedAt: (parent) => {
      return parent.returned_at;
    },
  },
};

module.exports = resolvers;
